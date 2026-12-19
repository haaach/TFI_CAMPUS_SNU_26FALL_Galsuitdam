import type {SummaryInput,SummaryField} from './contract.js';
import {fieldReasons} from './validation.js';
import {presentationReasons} from './presentation.js';
// 명시된 문형에만 적용한다. 생성 후보도 원문 검사와 독립 LLM 검토를 통과해야 한다.
export function includeNoticeCandidates(fields:SummaryField[],input:SummaryInput,existing:SummaryField[]=[]){
 const result=[...fields];
 for(const evidence of input.evidence){
  if(evidence.needsReview)continue;
  const source=evidence.quote,text=source.replace(/\s/g,'');
  const seeds:Array<{topic:'seat_view'|'stage_effects';summary:string;kind:RegExp}>=[];
  if(/수어통역사위치에따라/.test(text)&&/소품.{0,8}(?:가릴수|가림이?있을수)/.test(text)&&/(?:극|공연).{0,6}이해.{0,12}영향.{0,8}(?:없|않)/.test(text)){
   const objects=source.match(/(?:일부\s*)?(?:대도구\s*(?:또는|및)\s*)?소품/)?.[0];
   if(objects)seeds.push({topic:'seat_view',summary:(/접근성회차/.test(text)?'접근성 회차 ':'')+'수어통역사 위치에 따라 '+objects+' 가림 가능 · 극 이해에 영향 없음',kind:/가림|가릴|가려/});
  }
  if(/포그/.test(text)&&/먼지/.test(text)&&/객석/.test(text)&&/연무/.test(text)&&/향/.test(text)&&/전달될수/.test(text)&&/호흡기(?:에)?민감(?:하신)?관객/.test(text)){
   seeds.push({topic:'stage_effects',summary:(/인체에무해/.test(text)?'인체에 무해한 ':'')+'포그·'+(/일부먼지/.test(text)?'일부 ':'')+'먼지 연출로 객석에 일시적 연무·향·먼지 전달 가능 · 호흡기 민감 관객 유의',kind:/포그.*(?:전달|호흡기)/});
  }
  for(const seed of seeds){
   const candidate:SummaryField={category:'performance',topic:seed.topic,service:null,session:null,field:'notice',summary:seed.summary,limitation:null,status:'found',citations:[{evidenceId:evidence.id,quote:source}]};
   const covered=[...existing,...result].some(f=>(f.topic===seed.topic||!f.topic&&f.field==='notice')&&seed.kind.test(f.summary)&&f.citations.some(c=>c.evidenceId===evidence.id)&&!fieldReasons(f,input).length&&!presentationReasons(f).length);
   if(!covered&&result.length+existing.length<32&&!fieldReasons(candidate,input).length)result.push(candidate);
  }
 }
 return result;
}
