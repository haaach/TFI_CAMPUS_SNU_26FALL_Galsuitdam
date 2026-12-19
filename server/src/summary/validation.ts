import {allowedFields,type SummaryField,type SummaryInput} from './contract.js';
import {contextHints} from './context.js';
import {validTopic} from './topics.js';
import {headingOnly} from './evidence.js';
export type ValidationReason='missing_evidence'|'invalid_quote'|'low_ocr_confidence'|'category_mismatch'|'missing_accessibility_context'|'unsupported_number'|'invalid_conflict'|'lost_possibility'|'lost_required_application'|'lost_capacity'|'lost_contact_requirement'|'audience_irrelevant'|'lost_notice_scope'|'lost_impact_condition'|'heading_only_evidence'|'unsupported_age_restriction'|'lost_session_scope'|'lost_application_deadline';
const numbers=(s:string):string[]=>(s.match(/\d+/g)||[]).map(n=>String(Number(n)));
// 인용이 문장 중간에서 끝나도 같은 문장의 조건은 검사하되 옆 문장의 조건은 전파하지 않는다.
export function citationContext(source:string,quote:string){
  const start=source.indexOf(quote),end=start+quote.length;
  if(start<0)return '';
  const boundaries=[0,...Array.from(source.matchAll(/[.!?。](?=\s|$)|\n(?=\s*[-■•])/g),m=>m.index!+m[0].length),source.length];
  const left=[...boundaries].reverse().find(n=>n<=start)??0,right=boundaries.find(n=>n>=end)??source.length;
  return source.slice(left,right);
}
export function fieldReasons(field:SummaryField,input:SummaryInput):ValidationReason[]{
  const reasons=new Set<ValidationReason>(),byId=new Map(input.evidence.map(e=>[e.id,e]));
  const cited=field.citations.map(c=>byId.get(c.evidenceId));
  if(cited.some(e=>!e))reasons.add('missing_evidence');
  if(cited.some((e,i)=>e&&!e.quote.includes(field.citations[i]!.quote)))reasons.add('invalid_quote');
  if(cited.some(e=>e?.needsReview))reasons.add('low_ocr_confidence');
  if(field.citations.length&&field.citations.every(c=>headingOnly(c.quote)))reasons.add('heading_only_evidence');
  if(reasons.size)return [...reasons];
  const quotes=field.citations.map(c=>c.quote).join('\n');
  const continuations=contextHints(input).continuations;
  const context=field.citations.map((c,i)=>{
    const connected=continuations.find(g=>g.evidenceIds.includes(c.evidenceId)&&g.text.includes(c.quote));
    return citationContext(connected?.text||cited[i]!.quote,c.quote);
  }).join('\n');
  const text=field.summary+' '+(field.session||'')+' '+(field.limitation||'');
  // 연령 기준 미달을 미성년자 전체로 확대하지 않는다. 근거에서 미성년자 금지가 명시된 경우는 허용한다.
  if(/미성년자.{0,30}(?:입장|관람).{0,15}(?:불가|제한|금지)/.test(field.summary)&&!/미성년자.{0,30}(?:입장|관람).{0,15}(?:불가|제한|금지)/.test(context))reasons.add('unsupported_age_restriction');
  if(['mobility','application','sessions'].includes(field.category)){
    if(/전\s*회차/.test(context)&&!/전\s*회차|모든\s*회차/.test(field.summary))reasons.add('lost_session_scope');
    const deadline=context.match(/(?:관람일|공연일)\s*(\d+)\s*일\s*전(?:까지|에)/);
    if(deadline&&/신청|접수|예약/.test(context)&&!(new RegExp(`(?:관람일|공연일)\\s*${deadline[1]}\\s*일\\s*전`).test(field.summary)))reasons.add('lost_application_deadline');
  }
  if(!validTopic(field,quotes,context))reasons.add('category_mismatch');
  if(field.topic&&['stage_effects','seat_view'].includes(field.topic)){
    if(/접근성\s*회차/.test(context)&&/소음|가림|가릴|수어/.test(field.summary)&&!/접근성\s*회차/.test(field.summary))reasons.add('lost_notice_scope');
    if(/\d+\s*(?:층|열|번)/.test(context)&&/시야|좌석|자막|불빛/.test(field.summary)&&numbers(context).some(n=>!numbers(field.summary).includes(n)))reasons.add('lost_notice_scope');
    if(/(?:극|공연).{0,6}이해.{0,12}(?:영향.{0,12}(?:없|않)|영향없)/.test(context)&&/가림|가릴|시야/.test(field.summary)&&!/(?:극|공연).{0,6}이해.{0,12}(?:영향.{0,12}(?:없|않)|지장.{0,5}없)/.test(field.summary))reasons.add('lost_impact_condition');
  }
  if(field.category==='mobility'&&!field.topic&&!/이동\s*지원|동행|보행|인솔|집결|픽업|만남|안내견|시각|저시력/.test(field.summary))reasons.add('audience_irrelevant');
  if(field.category==='sessions'&&field.field==='support'&&/수어|자막/.test(field.summary)&&!/음성\s*해설|터치\s*투어|이동\s*지원|시각|저시력/.test(field.summary))reasons.add('audience_irrelevant');
  if(!allowedFields[field.category].includes(field.field))reasons.add('category_mismatch');
  if(field.category==='mobility'&&!field.topic&&!/이동\s*지원|보행|안내견|동행|인솔|집결|픽업|만남|시각|저시력/.test(context))reasons.add('missing_accessibility_context');
  if(field.category==='application'&&(!/신청|접수|예약|예매|마감|기한|인원|정원|선착순/.test(context)||!/음성\s*해설|터치\s*투어|접근성|휠체어|안내견|이동\s*지원|배리어프리|수어|자막/.test(context)))reasons.add('missing_accessibility_context');
  if(numbers(text).some(n=>!numbers(quotes).includes(n)))reasons.add('unsupported_number');
  if(field.status==='conflict'&&new Set(cited.map(e=>e!.materialId)).size<2)reasons.add('invalid_conflict');
  // ‘서비스 이용이 가능’과 ‘소음이 발생할 가능성’을 구분한다.
  const conditions:Array<[RegExp,RegExp,ValidationReason]>=[
    [/발생할\s*수|가림이\s*있을\s*수|가릴\s*수|변경될\s*수|전달될\s*수|튈\s*수|받을\s*수|가능성|우려/,/수\s*있|가능|우려/,'lost_possibility'],
    [/사전\s*신청.*필수|반드시.*신청/,/사전.*신청|신청.*필수|반드시.*신청/,'lost_required_application'],
    [/인원\s*제한|선착순|정원/,/인원|선착순|정원|명/,'lost_capacity'],
    [/문의\s*필요/,/문의/,'lost_contact_requirement']
  ];
  // 한계 문구는 패널에 표시하지 않는다. 필수 조건을 숨은 limitation에만 둬서는 안 된다.
  for(const [source,result,code] of conditions){
    // 같은 문단의 다른 소음·가림 주의사항을 단순 통역사 위치 설명에 강요하지 않는다.
    if(code==='lost_possibility'&&!/발생|소음|가림|가려|가릴|시야|변경|우려|연무|먼지|액체|불빛|눈부심|전달|튀|튐/.test(field.summary))continue;
    if(source.test(context)&&!result.test(field.summary))reasons.add(code);
  }
  return [...reasons];
}
