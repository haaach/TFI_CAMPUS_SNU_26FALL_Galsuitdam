import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {type SummaryField,type SummaryInput} from '../src/summary/contract.js';
import {contextHints} from '../src/summary/context.js';
import {fieldReasons} from '../src/summary/validation.js';
import {summarizeWithEvidence,type SummaryDiagnostics} from '../src/summary/service.js';
import {evaluateSummary} from '../scripts/evaluate-summary.js';
import {prepareCitations,exactQuote} from '../src/summary/citations.js';
import {coverageRequirements,missingCoverage} from '../src/summary/coverage.js';
const fixture=JSON.parse(readFileSync(new URL('../bench/cases/sample-sessions.json',import.meta.url),'utf8'));
const input:SummaryInput={schemaVersion:'1',requestId:'golden',context:fixture.context,materials:fixture.materials,
  evidence:fixture.quotes.map((quote:string,i:number)=>({id:`case-${i}`,materialId:'html-case',quote,method:'html'}))};
const candidate=(summary:string,indexes:number[],field:SummaryField['field']='notice',category:SummaryField['category']='sessions'):SummaryField=>({category,service:null,session:null,field,summary,limitation:null,status:'found',citations:indexes.map(i=>({evidenceId:`case-${i}`,quote:input.evidence[i]!.quote}))});
const expected=[
  candidate('접근성 회차는 5월 7일(토) 15시, 5월 8일(일) 15시, 5월 9일(월) 19시 30분입니다.',[4],'schedule'),
  candidate('무대모형 터치투어, 음성해설, 개방형 및 폐쇄형 한글자막해설, 한국수어통역와 이동지원 서비스를 제공합니다.',[5],'support'),
  candidate('음성해설 수신기 사용으로 기기 소음이 발생할 수 있습니다.',[1,2]),
  candidate('다수의 수어통역사가 배우 동선에 따라 이동하거나 무대 사이드에서 통역합니다. 통역사 위치에 따라 대도구 또는 소품 가림이 있을 수 있지만 극의 이해에는 영향을 끼치지 않습니다.',[2]),
  candidate('접근성 회차에 한해 장애인 관객 우선예매를 별빛극단 홈페이지에서 3월 30일(수) 14시부터 4월 4일(일) 17시까지 진행합니다.',[7],'application','application'),
  candidate('이동지원 서비스를 제공합니다.',[5],'support','mobility')
];
it('사용자가 제시한 명확한 회차·서비스·주의사항·우선예매를 코드 검사가 과도하게 제외하지 않는다',()=>{
  for(const f of expected)expect(fieldReasons(f,input),f.summary).toEqual([]);
  const score=evaluateSummary(expected,fixture.facts);expect(score.missing).toEqual([]);expect(score.total).toBe(13);
});
it('분리된 발생/할 수 있습니다의 문맥을 복원하며 자료나 항목 경계를 넘겨 합치지 않는다',()=>{
  const hints=contextHints(input);expect(hints.continuations[0]!.text).toContain('소음이 발생할 수 있습니다.');
  expect(hints.continuations[0]!.evidenceIds).toEqual(['case-0','case-1','case-2']);
  const other=structuredClone(input);other.evidence[2]!.materialId='other';
  expect(contextHints(other).continuations.some(g=>g.evidenceIds.includes('case-1')&&g.evidenceIds.includes('case-2'))).toBe(false);
});
it('인용한 일정 문장 옆의 소음·필수 조건을 일정 요약에 전파하지 않는다',()=>{
  const i=structuredClone(input),quote='음성해설 수신기에서 소음이 발생할 수 있습니다. 음성해설 회차는 5월 7일 15시입니다. 사전 신청 필수입니다.';
  i.evidence=[{id:'whole',materialId:'html-case',method:'html',quote}];
  const f:SummaryField={...expected[0]!,summary:'음성해설 회차는 5월 7일 15시입니다.',citations:[{evidenceId:'whole',quote:'음성해설 회차는 5월 7일 15시입니다.'}]};
  expect(fieldReasons(f,i)).toEqual([]);
  const bad={...expected[2]!,summary:'기기 소음이 발생합니다.'};expect(fieldReasons(bad,input)).toContain('lost_possibility');
});
it('낮은 확신 OCR만 거부하고 독립된 명확한 HTML 근거는 유지한다',()=>{
  const i=structuredClone(input);i.evidence.push({id:'ocr',materialId:'image',method:'ocr',quote:input.evidence[4]!.quote,needsReview:true});
  const f={...expected[0]!,citations:[{evidenceId:'ocr',quote:i.evidence.at(-1)!.quote}]};
  expect(fieldReasons(f,i)).toContain('low_ocr_confidence');expect(fieldReasons(expected[0]!,i)).toEqual([]);
});
it('서버 내부 진단에는 코드만 기록하고 HTTP 결과에 후보별 탈락 이유를 포함하지 않는다',async()=>{
  let count=0,diagnostics:SummaryDiagnostics|undefined;
  const fields=[...expected,candidate('기기 소음이 발생합니다.',[1,2])];
  const result=await summarizeWithEvidence(input,{generate:async(_,payload)=>++count===1?{fields}:{checks:Object.fromEntries((payload as any).candidates.map((c:any)=>[c.candidateId,'supported']))}},new AbortController().signal,d=>diagnostics=d);
  expect(result.fields).toHaveLength(expected.length);expect(evaluateSummary(result.fields,fixture.facts).missing).toEqual([]);
  expect(diagnostics!.entries.some(entry=>entry.reasons.includes('lost_possibility'))).toBe(true);
  expect(JSON.stringify(diagnostics)).not.toContain('음성해설');
  expect(result).not.toHaveProperty('entries');expect(result).not.toHaveProperty('diagnostics');
});
it('정답 대조는 잘못된 회차 연결과 중요 사실 누락을 검출한다',()=>{
  const bad=expected.filter(f=>f.field!=='application').map(f=>({...f,summary:f.summary.replace('5월 8일(일) 15시','5월 8일(일) 19시')}));
  const score=evaluateSummary(bad,fixture.facts);
  expect(score.missing).toContain('session-may-8');expect(score.missing).toContain('priority-booking-scope');
});
it('명시된 회차의 유일한 실제 인용을 검토 전에 보충하고 새 값은 만들지 않는다',()=>{
  const continuation=prepareCitations({...expected[2]!,citations:[expected[2]!.citations[0]!]},input);
  expect(continuation.citations.map(c=>c.evidenceId)).toEqual(expect.arrayContaining(['case-1','case-2']));
  const session='5월 7일(토) 15시, 5월 8일(일) 15시, 5월 9일(월) 19시30분';
  const f={...expected[1]!,session};
  expect(fieldReasons(f,input)).toContain('unsupported_number');
  const prepared=prepareCitations(f,input);
  expect(prepared.citations.at(-1)).toEqual({evidenceId:'case-4',quote:session});
  expect(fieldReasons(prepared,input)).toEqual([]);
  const invented=prepareCitations({...f,session:'2027년 5월 7일 15시'},input);
  expect(invented.citations).toHaveLength(1);expect(fieldReasons(invented,input)).toContain('unsupported_number');
  const duplicate=structuredClone(input);duplicate.evidence.push({...input.evidence[4]!,id:'duplicate'});
  expect(prepareCitations(f,duplicate).citations).toHaveLength(1);
  const other=structuredClone(input);other.evidence[4]!.materialId='other';
  expect(prepareCitations(f,other).citations).toHaveLength(1);
  const formatted=prepareCitations({...f,session:'5월 7일 15:00, 5월 8일 15:00, 5월 9일 19:30'},input);
  expect(formatted.citations.at(-1)!.evidenceId).toBe('case-4');
  expect(fieldReasons(formatted,input)).toEqual([]);
  expect(prepareCitations({...f,session:'5월 9일 15시'},input).citations).toHaveLength(1);
});
it('공백이 달라진 인용은 실제 원문 문자열로만 복원한다',()=>{
  expect(exactQuote('음성해설 수신기\n사용 안내','음성해설수신기 사용안내')).toBe('음성해설 수신기\n사용 안내');
  expect(exactQuote('기기 소음이 발생할 수 있습니다.','기기 소음이 발생합니다.')).toBe('기기 소음이 발생합니다.');
  const wrong={...expected[2]!,citations:[{evidenceId:'case-1',quote:'기기 소음이 발생합니다.'}]};
  expect(prepareCitations(wrong,input).citations[0]!.quote).toBe(input.evidence[1]!.quote);
  expect(fieldReasons(prepareCitations({...wrong,summary:'기기 소음이 발생합니다.'},input),input)).toContain('lost_possibility');
});
it('후보에 빠진 통역사 위치·소품 가림은 한 번 보완하고 동일 검토를 통과해야 표시한다',async()=>{
  const initial=expected.filter((_,i)=>i!==3);let calls=0;
  const result=await summarizeWithEvidence(input,{generate:async(instructions,data)=>{
    calls++;const payload=data as any;
    if(calls===1)return {fields:initial};
    if(calls===3){expect(payload.missingCoverage.map((r:any)=>r.topic)).toEqual(['interpreter_position']);return {fields:[expected[3]]};}
    return {checks:Object.fromEntries(payload.candidates.map((c:any)=>[c.candidateId,'supported']))};
  }},new AbortController().signal);
  expect(calls).toBe(4);expect(result.analysisStatus).toBe('complete');expect(evaluateSummary(result.fields,fixture.facts).missing).toEqual([]);
});
it('누락 보완이 실패해도 이미 확인된 일정·서비스·우선예매를 유지하고 반복 호출하지 않는다',async()=>{
  const initial=expected.filter((_,i)=>i!==3);let calls=0;
  const result=await summarizeWithEvidence(input,{generate:async(instructions,data)=>{
    calls++;if(calls===1)return {fields:initial};if(calls===3)throw Error('repair failed');
    return {checks:Object.fromEntries((data as any).candidates.map((c:any)=>[c.candidateId,'supported']))};
  }},new AbortController().signal);
  expect(calls).toBe(3);expect(result.analysisStatus).toBe('partial');expect(result.fields).toHaveLength(initial.length+1);
  expect(missingCoverage(coverageRequirements(input),result.fields).map(r=>r.topic)).toEqual(['interpreter_position']);
});
