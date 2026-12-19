import type {SummaryField,SummaryInput} from './contract.js';
import {fieldReasons} from './validation.js';
// 명확한 병렬 서비스 목록만 보완한다. 날짜·조건·부정·알 수 없는 문구가 있으면 적용하지 않는다.
// 생성한 후보도 일반 후보와 동일하게 코드 검사와 독립 LLM 검토를 통과해야 한다.
export function availabilityCandidates(input:SummaryInput):SummaryField[]{
  const result:SummaryField[]=[];
  const patterns=[['audio_description',/(?:음성\s*해설|화면\s*해설)/],['touch_tour',/(?:무대모형\s*)?터치\s*투어/],['guided_walk',/(?:안내\s*보행\s*지원|이동\s*지원)/]] as const;
  for(const source of input.evidence){
    if(source.needsReview)continue;
    const match=source.quote.trim().match(/^(?:[-■]\s*)?(.+?)\s*(?:서비스\s*)?이용(?:이)?\s*가능(?:합니다|함|하다)\.?$/);
    if(!match)continue;const list=match[1]!;
    let rest=list;for(const [,pattern] of patterns)rest=rest.replace(new RegExp(pattern.source,'g'),'');
    rest=rest.replace(/한국\s*수어\s*통역|수어\s*통역|개방형|폐쇄형|한글\s*자막\s*해설|자막\s*해설/g,'').replace(/서비스|및|와|과|[\s,·/]/g,'');
    if(rest)continue;
    for(const [topic,pattern] of patterns){const name=list.match(pattern)?.[0];if(!name)continue;
      result.push({category:topic==='guided_walk'?'mobility':'sessions',topic,service:topic,session:null,field:'support',summary:`${name} 이용 가능`,limitation:null,status:'found',citations:[{evidenceId:source.id,quote:source.quote}]});
    }
  }
  return result;
}
export function includeAvailability(candidates:SummaryField[],input:SummaryInput,existing:SummaryField[]=[]){
  const result=[...candidates];
  for(const seed of availabilityCandidates(input)){
    const covered=[...existing,...result].some(f=>f.field==='support'&&f.citations.some(c=>c.evidenceId===seed.citations[0]!.evidenceId)&&
      (f.topic===seed.topic||!f.topic&&f.summary.includes(seed.summary.replace(' 이용 가능','')))&&!fieldReasons(f,input).length);
    if(!covered&&existing.length+result.length<32)result.push(seed);
  }
  return result;
}
