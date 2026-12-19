import {Draft,Review,draftSchema,createReviewSchema,type SummaryInput,type SummaryField} from './contract.js';
import {SummaryError,type JsonProvider} from './openai.js';
import {fieldReasons,type ValidationReason} from './validation.js';
import {contextHints} from './context.js';
import {prepareCitations} from './citations.js';
import {coverageRequirements,missingCoverage,basicInformationOcrEvidence} from './coverage.js';
import {includeAvailability} from './availability.js';
import {approvedPrompts} from './prompts.js';
import {normalizePerformanceTopic,stripCitationMarkers,compactEnding,presentationReasons,deduplicateFields} from './presentation.js';
import {includeNoticeCandidates} from './notices.js';
import {basicInformationCandidates} from './basic-information.js';

export interface SummaryDiagnostics {candidateCount:number;acceptedCount:number;entries:Array<{candidateId:string;category:string;reasons:Array<ValidationReason|'summary_not_compact'|'review_unsupported'|'review_uncertain'>}>;coverage?:{expected:number;missingTopics:string[];repairAttempted:boolean;repairFailureCode?:string}}

export const instructions=approvedPrompts.summary;
const reviewInstructions=approvedPrompts.review;
// 형식 검사와 의미 검토를 구분한다. 이 검사는 의미 정확성을 증명하지 않는다.
export function validateField(field:SummaryField,input:SummaryInput):boolean{
  return !fieldReasons(field,input).length;
}
export async function summarizeWithEvidence(input:SummaryInput,provider:JsonProvider,signal:AbortSignal,diagnose?:(d:SummaryDiagnostics)=>void){
  const started=Date.now();
  // 추가 보완은 독립적인 짧은 제한을 둔다. 이미 검토한 결과를 대기 중인 부가 요청이 지우지 않도록 한다.
  const optional=async<T>(ms:number,work:(local:AbortSignal)=>Promise<T>):Promise<T>=>{
    if(signal.aborted)throw new SummaryError('summary_timeout');
    if(ms<=0)throw new SummaryError('summary_optional_timeout');
    const ctrl=new AbortController(),abort=()=>ctrl.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,ms);
    try{
      return await Promise.race([work(ctrl.signal),new Promise<never>((_,reject)=>ctrl.signal.addEventListener('abort',()=>reject(new SummaryError(signal.aborted?'summary_timeout':'summary_optional_timeout')),{once:true}))]);
    }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
  };
  const optionalTime=(maximum:number)=>Math.max(0,Math.min(maximum,75000-(Date.now()-started)));
  const hints=contextHints(input),requirements=coverageRequirements(input);
  const basicEvidence=basicInformationOcrEvidence(input);
  const basicPromise=basicEvidence.length?optional(20000,local=>provider.generate(instructions,{evidence:basicEvidence,contextHints:contextHints({...input,evidence:basicEvidence}),requiredFacts:requirements.filter(r=>basicEvidence.some(e=>e.id===r.evidenceId)&&(r.serviceTopic==='synopsis'||r.serviceTopic==='cast'))},draftSchema,local)).then(value=>Draft.safeParse(value),()=>null):Promise.resolve(null);
  const draft=Draft.safeParse(await provider.generate(instructions,{evidence:input.evidence,contextHints:hints,requiredFacts:requirements},draftSchema,signal));
  if(!draft.success)throw new SummaryError('summary_invalid_response');
  const prepare=(f:SummaryField)=>compactEnding(stripCitationMarkers(normalizePerformanceTopic(prepareCitations(f,input))));
  const candidates=includeNoticeCandidates(includeAvailability(draft.data.fields.map(prepare),input),input),entries:SummaryDiagnostics['entries']=[];
  const basicCandidates=basicInformationCandidates(input);
  const prelimValid=candidates.filter(f=>!fieldReasons(f,input).length&&!presentationReasons(f).length);
  const citedCast=new Set(prelimValid.filter(f=>f.topic==='cast').flatMap(f=>f.citations.map(c=>c.evidenceId)));
  // 원문 기반 기본정보를 최초 검토에 함께 넣어 별도 검토를 기다리는 시간을 줄인다.
  candidates.push(...basicCandidates.filter(f=>f.topic==='synopsis'?!prelimValid.some(a=>a.topic==='synopsis'):f.citations.some(c=>!citedCast.has(c.evidenceId))).map(prepare));
  const reviewFields=async(batch:SummaryField[],prefix:string,reviewSignal=signal)=>{
    if(!batch.length)return [];
    // 후보가 전부 코드 검사에서 탈락하면 독립 검토 요청을 생략하고 즉시 누락 보완으로 간다.
    const preliminary=batch.map((f,i)=>({candidateId:`${prefix}-${i}`,category:f.category,reasons:[...fieldReasons(f,input),...presentationReasons(f)]}));
    entries.push(...preliminary.filter(entry=>entry.reasons.length));
    const reviewCandidates=batch.flatMap((field,i)=>preliminary[i]!.reasons.length?[]:[{candidateId:`${prefix}-${i}`,field}]),reviewIds=reviewCandidates.map(c=>c.candidateId);
    if(!reviewCandidates.length)return [];
    const review=Review.safeParse(await provider.generate(reviewInstructions,{evidence:input.evidence,contextHints:hints,candidates:reviewCandidates},createReviewSchema(reviewIds),reviewSignal));
    if(reviewSignal.aborted)throw new SummaryError('summary_optional_timeout');
    if(!review.success)throw new SummaryError('summary_review_invalid');
    const checks=review.data.checks;
    if(Object.keys(checks).length!==reviewIds.length||reviewIds.some(id=>!Object.hasOwn(checks,id)))throw new SummaryError('summary_review_incomplete');
    const results:SummaryDiagnostics['entries']=reviewCandidates.map(({candidateId,field})=>({candidateId,category:field.category,reasons:checks[candidateId]==='supported'?[]:[checks[candidateId]==='uncertain'?'review_uncertain' as const:'review_unsupported' as const]}));
    entries.push(...results);return reviewCandidates.filter((_,i)=>!results[i]!.reasons.length).map(c=>c.field);
  };
  const accepted=await reviewFields(candidates,'candidate');
  while(accepted.length>32){
    let index=accepted.length-1;
    while(index>=0&&!(accepted[index]!.category==='performance'&&accepted[index]!.topic!=='synopsis'&&accepted[index]!.topic!=='cast'))index--;
    accepted.splice(index>=0?index:accepted.length-1,1);
  }
  // 32개 한도가 찬 경우에도 원문에서 확인된 작품 소개·출연/제작진을 보완할 여지를 남긴다.
  // 접근성 결과와 기존 기본정보는 밀어내지 않으며 보완이 실패하면 자리를 복구한다.
  const deferred:SummaryField[]=[];
  const essential=missingCoverage(requirements,accepted).filter(r=>r.topic==='performance'&&(r.serviceTopic==='synopsis'||r.serviceTopic==='cast'));
  const existingCastEvidence=new Set(accepted.filter(f=>f.category==='performance'&&f.topic==='cast').flatMap(f=>f.citations.map(c=>c.evidenceId)));
  const missingBasicCandidates=basicCandidates.filter(f=>f.topic==='cast'?f.citations.some(c=>!existingCastEvidence.has(c.evidenceId)):!accepted.some(a=>a.topic==='synopsis'));
  const missingCast=missingBasicCandidates.find(f=>f.topic==='cast');
  if(missingCast&&!essential.some(r=>r.serviceTopic==='cast'))essential.push({evidenceId:missingCast.citations[0]!.evidenceId,topic:'performance',serviceTopic:'cast'});
  const reserved=(essential.some(r=>r.serviceTopic==='synopsis')?1:0)+(essential.some(r=>r.serviceTopic==='cast')?2:0);
  while(reserved&&accepted.length>32-reserved){
    let index=accepted.length-1;
    while(index>=0&&!(accepted[index]!.category==='performance'&&accepted[index]!.topic!=='synopsis'&&accepted[index]!.topic!=='cast'))index--;
    if(index<0)break;deferred.unshift(accepted.splice(index,1)[0]!);
  }
  const basicDraft=await basicPromise;
  let repairIncomplete=false,repairFailureCode:string|undefined;
  if(essential.length&&accepted.length<32){
    const aiFields=(basicDraft?.success?basicDraft.data.fields:[]).map(prepare);
    const hasUsableSynopsis=aiFields.some(f=>f.topic==='synopsis'&&!fieldReasons(f,input).length&&!presentationReasons(f).length);
    const choices=[...missingBasicCandidates.filter(f=>f.topic!=='synopsis'||!hasUsableSynopsis),...aiFields].filter(f=>f.category==='performance'&&essential.some(r=>r.serviceTopic===f.topic)).map(prepare);
    const preferred=[...new Set(essential.map(r=>r.serviceTopic))].flatMap(topic=>choices.find(f=>f.topic===topic)||[]);
    const basicFields=[...preferred,...choices.filter(f=>!preferred.includes(f))].slice(0,32-accepted.length);
    candidates.push(...basicFields);
    try{if(basicFields.length)accepted.push(...await optional(optionalTime(12000),local=>reviewFields(basicFields,'basic',local)));}
    catch(e){if(signal.aborted)throw new SummaryError('summary_timeout');repairIncomplete=true;repairFailureCode=e instanceof SummaryError?e.code:'summary_review_failed';}
  }
  // 아예 후보로 제시되지 않은 사실만 한 번 보완한다. 탈락 후보를 무한 재시도하지 않는다.
  const missing=missingCoverage(requirements,accepted);
  // 기존 누락 점검에 잡히지 않는 긴 복사문·문장형 후보도 같은 승인 보완 호출로 다시 정리한다.
  for(const f of candidates.filter(f=>presentationReasons(f).length))for(const citation of f.citations){
    if(!accepted.some(a=>a.topic===f.topic&&a.citations.some(c=>c.evidenceId===citation.evidenceId))&&!missing.some(r=>r.evidenceId===citation.evidenceId&&r.serviceTopic===f.topic))missing.push({evidenceId:citation.evidenceId,topic:f.category==='performance'?'performance':'service',serviceTopic:f.topic});
  }
  // 탈락 후보의 근거도 추적한다. 검토 대상은 해당 원문이지 탈락 문장을 사실로 채택하는 것이 아니다.
  for(const f of candidates.filter(f=>!accepted.includes(f)))for(const citation of f.citations){
    const source=input.evidence.find(e=>e.id===citation.evidenceId);
    if(!source||source.needsReview||!f.topic)continue;
    if(accepted.some(a=>a.topic===f.topic&&a.citations.some(c=>c.evidenceId===citation.evidenceId)))continue;
    const topic=f.category==='performance'?'performance':'service';
    if(!missing.some(r=>r.evidenceId===citation.evidenceId&&r.topic===topic&&r.serviceTopic===f.topic))missing.push({evidenceId:citation.evidenceId,topic,serviceTopic:f.topic});
  }
  let repairAttempted=false;
  const remaining=32-accepted.length;
  if(missing.length&&remaining>0){
    repairAttempted=true;
    try{
      await optional(optionalTime(15000),async local=>{
      const repair=Draft.safeParse(await provider.generate(approvedPrompts.repair,{evidence:input.evidence,contextHints:hints,existingFields:accepted,missingCoverage:missing},draftSchema,local));
      if(local.aborted)throw new SummaryError('summary_optional_timeout');
      if(!repair.success)throw new SummaryError('summary_invalid_response');
      // 탈락 후보는 최종 32칸을 차지하지 않는다. 명확한 원문 기반 후보도 같은 독립 검토를 받는다.
      const seeds=includeNoticeCandidates(includeAvailability([],input,accepted),input,accepted);
      const seen=new Set<string>();
      const proposals=[...seeds,...repair.data.fields.map(prepare)];
      // 빠진 기본정보를 먼저 검토하되, 실제 원문 인용과 독립 검토 규칙은 동일하게 적용한다.
      proposals.sort((a,b)=>Number(essential.some(r=>r.serviceTopic===b.topic))-Number(essential.some(r=>r.serviceTopic===a.topic)));
      const additions=proposals.filter(f=>{const key=JSON.stringify([f.category,f.topic,f.summary,f.citations]);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,remaining);
      const approved=await reviewFields(additions,'repair',local);candidates.push(...additions);accepted.push(...approved);
      });
    }catch(e){if(signal.aborted)throw new SummaryError('summary_timeout');repairIncomplete=true;repairFailureCode=e instanceof SummaryError?e.code:'summary_repair_failed';}
  }
  accepted.push(...deferred.slice(0,32-accepted.length));
  if(!accepted.length&&repairFailureCode==='summary_optional_timeout')throw new SummaryError('summary_timeout');
  const missingFinal=missingCoverage(requirements,accepted);
  diagnose?.({candidateCount:candidates.length,acceptedCount:accepted.length,entries,coverage:{expected:requirements.length,missingTopics:missingFinal.map(r=>r.topic),repairAttempted,...(repairFailureCode?{repairFailureCode}:{})}});
  const fields=deduplicateFields(accepted).map((f,i)=>({...f,id:`field-${i+1}`,evidenceIds:[...new Set(f.citations.map(c=>c.evidenceId))]}));
  return {schemaVersion:'1',requestId:input.requestId,performanceId:input.context.performanceId,
    analysisStatus:accepted.length<candidates.length||missingFinal.length||repairIncomplete?'partial':'complete',fields,
    rejectedCount:candidates.length-accepted.length,
    checkedMaterialIds:input.materials.filter(m=>m.status==='processed').map(m=>m.id),timings:{totalMs:Date.now()-started}};
}
