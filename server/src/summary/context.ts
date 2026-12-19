import type {SummaryInput} from './contract.js';
import {isScheduleQuote,basicInformationRequirements} from './coverage.js';
// 원문 ID는 유지한다. 이 힌트는 문맥 연결을 돕지만 새로운 사실이나 근거를 생성하지 않는다.
export function contextHints(input:SummaryInput){
  const byId=new Map(input.evidence.map(e=>[e.id,e]));
  const groups:Array<{evidenceIds:string[];text:string}>=[];
  for(const e of input.evidence){
    const previous=groups.at(-1),last=previous&&byId.get(previous.evidenceIds.at(-1)!);
    const continuation=last?.method==='html'&&e.method==='html'&&last.materialId===e.materialId&&
      !/[.!?。]\s*$/.test(last.quote)&&!/^\s*[-■•〈<]/.test(e.quote)&&
      (/^(할\s*수|될\s*수|있을\s*수|수\s*있|습니다|합니다)/.test(e.quote)||/(?:의|인한|발생|사용)\s*$/.test(last.quote));
    if(continuation&&previous&&previous.text.length+e.quote.length<12000){
      previous.evidenceIds.push(e.id);previous.text+=(/발생$/.test(last!.quote)&&/^할/.test(e.quote)?'':' ')+e.quote;
    }else groups.push({evidenceIds:[e.id],text:e.quote});
  }
  const checklist=input.evidence.flatMap(e=>{
    const kinds:string[]=[];
    if(isScheduleQuote(e.quote))kinds.push('schedule');
    if(/(?:음성\s*해설|수어|자막|터치\s*투어|이동\s*지원)/.test(e.quote)&&/이용|제공|가능/.test(e.quote))kinds.push('support');
    if(/우선\s*예매/.test(e.quote)&&/장애인|접근성/.test(e.quote))kinds.push('priority_booking');
    if(/소음|가림|수어통역사/.test(e.quote))kinds.push('notice');
    return kinds.length?[{evidenceId:e.id,kinds}]:[];
  });
  // 원문을 바꾸거나 사실 간 관계를 추정하지 않는다. 이용 판단에 중요한 단서를 ID와 함께 전달한다.
  const criticalFacts=input.evidence.filter(e=>!e.needsReview).flatMap(e=>{
    const kinds:string[]=[];
    if(/(?:010|0\d{1,2})[-. ]\d{3,4}[-. ]\d{4}|\b\d{4}[-.]\d{4}\b/.test(e.quote))kinds.push('phone');
    if(/https?:\/\/[^\s]+/.test(e.quote))kinds.push('application_link');
    if(/(?:전\s*회차|관람일.{0,10}전|사전\s*신청|선착순|회차\s*당|동반인|시각장애|연령|할인|증빙)/.test(e.quote))kinds.push('condition');
    if(/터치\s*투어|안내\s*보행|이동\s*지원|안내견|음성\s*해설/.test(e.quote))kinds.push('accessibility');
    return kinds.length?[{evidenceId:e.id,kinds}]:[];
  });
  return {continuations:groups.filter(g=>g.evidenceIds.length>1),checklist,criticalFacts,basicInformation:basicInformationRequirements(input)};
}
