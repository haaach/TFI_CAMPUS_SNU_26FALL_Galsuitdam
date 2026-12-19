import type {SummaryField,SummaryInput} from './contract.js';
import {contextHints} from './context.js';
import {isScheduleQuote} from './coverage.js';
const canonical=(s:string)=>s.replace(/\([월화수목금토일]\)|[월화수목금토일]요일|\s/g,'').replace(/(\d{1,2}):(\d{2})/g,(_,h,m)=>`${Number(h)}시${Number(m)?Number(m)+'분':''}`);
function supportsSession(source:string,session:string){
  const original=canonical(source),value=canonical(session),dates=value.match(/\d+월\d+일(?:\d+시(?:\d+분)?)?/g)||[];
  const nums=(s:string):string[]=>s.match(/\d+/g)||[];
  return isScheduleQuote(source)&&dates.length>0&&dates.every(date=>original.includes(date))&&nums(value).every(n=>nums(original).includes(n));
}
export function exactQuote(source:string,quote:string){
  if(source.includes(quote))return quote;
  const positions:number[]=[],characters:string[]=[];
  for(let i=0;i<source.length;i++)if(!/\s/.test(source[i]!)){positions.push(i);characters.push(source[i]!);}
  const target=quote.replace(/\s/g,''),index=characters.join('').indexOf(target);
  return target&&index>=0?source.slice(positions[index],positions[index+target.length-1]!+1):quote;
}
// 문구를 고치지 않는다. 공백만 다른 인용은 실제 문자열로 복원하고, 명시된 회차 값의
// 유일한 동일 문자열 근거를 보충해 별도 의미 검토에 넘긴다. 관계가 맞는지는 검토가 판단한다.
export function prepareCitations(field:SummaryField,input:SummaryInput):SummaryField{
  const byId=new Map(input.evidence.map(e=>[e.id,e]));
  const citations=field.citations.map(c=>{
    const source=byId.get(c.evidenceId);if(!source)return c;
    const restored=exactQuote(source.quote,c.quote);
    // AI의 인용 재작성은 사용하지 않는다. ID의 실제 원문을 의미 검토에 다시 제공한다.
    return {...c,quote:source.quote.includes(restored)?restored:source.quote};
  });
  for(const group of contextHints(input).continuations){
    const incomplete=citations.some(c=>{
      if(!group.evidenceIds.includes(c.evidenceId))return false;
      const start=group.text.indexOf(c.quote);if(start<0)return false;
      const boundaries=[0,...Array.from(group.text.matchAll(/[.!?。](?=\s|$)/g),m=>m.index!+m[0].length),group.text.length];
      const left=[...boundaries].reverse().find(n=>n<=start)??0,right=boundaries.find(n=>n>=start+c.quote.length)??group.text.length;
      return !byId.get(c.evidenceId)!.quote.includes(group.text.slice(left,right).trim());
    });
    if(!incomplete)continue;
    for(const id of group.evidenceIds)if(!citations.some(c=>c.evidenceId===id)&&citations.length<16)citations.push({evidenceId:id,quote:byId.get(id)!.quote});
  }
  const session=field.session;let resolvedSession=session;
  if(session&&/\d/.test(session)&&!citations.some(c=>c.quote.includes(session))&&citations.length<16){
    const scope=new Set(citations.map(c=>byId.get(c.evidenceId)?.materialId));
    const matches=input.evidence.filter(e=>scope.has(e.materialId)&&!e.needsReview&&(e.quote.includes(session)||supportsSession(e.quote,session)));
    if(matches.length===1&&!citations.some(c=>c.evidenceId===matches[0]!.id))citations.push({evidenceId:matches[0]!.id,quote:matches[0]!.quote.includes(session)?session:matches[0]!.quote});
    if(matches.length===1&&!matches[0]!.quote.includes(session))resolvedSession=canonical(session);
  }
  const reliable=citations.filter(c=>byId.has(c.evidenceId)&&!byId.get(c.evidenceId)!.needsReview);
  // 명확한 근거가 남아 있으면 낮은 신뢰도 OCR을 빼고 전체 주장 재검토를 받는다.
  return {...field,session:resolvedSession,citations:reliable.length?reliable:citations};
}
