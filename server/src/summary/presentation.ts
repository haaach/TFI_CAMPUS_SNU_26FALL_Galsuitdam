import type {SummaryField} from './contract.js';

// 원문에 등장하는 소재와 실제 관객에게 적용되는 안내를 구분한다.
// '총성을 들은 주인공' 같은 줄거리는 관람 안내로 재분류하지 않는다.
export const performanceNoticePatterns:Record<string,RegExp>={
  seat_view:/(?:시야\s*(?:제한|차이)|소품.{0,16}(?:가림|가릴)|대도구.{0,16}(?:가림|가릴)|좌석.{0,24}(?:가려|가림|보이지)|수어\s*통역사.{0,40}(?:동선|사이드|위치|이동))/,
  stage_effects:/(?:섬광\s*(?:조명|효과)|(?:전조등|조명|화면).{0,25}(?:눈부심|불빛|영향)|(?:기기|수신기).{0,25}소음|갑작스러운\s*큰\s*(?:소리|음향)|화약\s*총성|(?:포그|안개\s*효과|먼지\s*날림|매연).{0,30}(?:연출|사용|발생|전달|영향)|(?:연출|장면).{0,30}(?:포그|매연|먼지)|(?:객석|관객).{0,35}(?:연무|향|먼지|액체)|호흡기.{0,25}(?:민감|유의))/,
  content_warning:/(?:자살|유혈|폭력|성폭력).{0,25}(?:묘사|표현).{0,25}(?:포함|연출|주의|유의)|(?:민감한\s*소재|트리거\s*워닝)/,
  admission:/(?:입장|재입장|퇴장).{0,30}(?:불가|제한|가능|허용|시작|분\s*전)|(?:객석|로비).{0,20}(?:입장|개방)/,
  ticket_pickup:/(?:티켓|표).{0,25}(?:수령|수취)|(?:대리\s*수령|신분증.{0,20}지참)/,
  booking_policy:/(?:취소|환불|변경|양도).{0,30}(?:불가|가능|수수료|기한|정책)|(?:취소|환불)\s*안내/,
  facilities:/(?:매표소|물품\s*보관|아트숍|엘리베이터|화장실|층간\s*(?:이동|계단)|로비\s*이용)/,
  parking:/(?:주차|차량\s*진입\s*통제)/,
  age:/(?:관람\s*연령|\d+\s*세\s*이상|미취학\s*아동|출생자)/,
  runtime:/(?:러닝\s*타임|공연\s*시간\s*[:：]|인터미션|휴식\s*시간|공연\s*소요)/,
  schedule:/(?:공연\s*(?:기간|일정|일시)|공연일\s*[:：])/,
  venue:/(?:공연\s*장소|공연장\s*[:：])/
};
export const noticeTopic=(text:string)=>Object.entries(performanceNoticePatterns).find(([,pattern])=>pattern.test(text))?.[0];

// 글을 고치지 않고 명확한 오분류만 바로잡은 뒤 독립 검토에 넘긴다.
export function normalizePerformanceTopic(field:SummaryField):SummaryField{
  if(field.category!=='performance')return field;
  field={...field,summary:field.summary.replace(/^본\s*공연(?:은|에서는)?\s*/,'')};
  let topic=noticeTopic(field.summary) as SummaryField['topic'];
  if(!topic&&field.topic==='basic'){
    const source=field.citations.map(c=>c.quote).join('\n');
    const labels=[['schedule',/공연\s*(?:기간|일정|일시)\s*[:：]/],['runtime',/(?:러닝\s*타임|공연\s*소요\s*시간)\s*[:：]/],['age',/관람\s*연령\s*[:：]/],['venue',/공연\s*장소\s*[:：]/]] as const;
    const matches=labels.filter(([,pattern])=>pattern.test(source));if(matches.length===1)topic=matches[0]![0];
  }
  return topic?{...field,topic,service:null,...(['stage_effects','content_warning','seat_view'].includes(topic)?{field:'notice' as const}:{})}:{...field,service:null};
}
export const summaryPattern='^[^\\r\\n]{1,180}$';
// 한 문장 끝의 명확한 서술 종결만 줄인다. 부정·조건이나 문장 중간은 바꾸지 않는다.
// 모델이 요약 뒤에 덧붙인 내부 근거 ID만 제거한다. 실제 인용 배열과 일치하지 않으면 보존한다.
export function stripCitationMarkers(field:SummaryField):SummaryField{
  const known=new Set(field.citations.map(c=>c.evidenceId));
  const summary=field.summary.replace(/\s*\((e\d+(?:\s*[,，]\s*e\d+)*)\)([.!。]?)\s*$/i,(whole,ids:string,punctuation:string)=>
    ids.split(/\s*[,，]\s*/).every(id=>known.has(id))?punctuation:whole);
  return summary===field.summary?field:{...field,summary};
}
export function compactEnding(field:SummaryField):SummaryField{
  const text=field.summary.trim();
  if(text.length>110||/[.!?。]\s*\S/.test(text))return field;
  const short=text.replace(/운영합니다\.?$/,'운영').replace(/제공합니다\.?$/,'제공')
    .replace(/가능합니다\.?$/,'가능').replace(/필요합니다\.?$/,'필요')
    .replace(/있습니다\.?$/,'있음');
  return short===field.summary?field:{...field,summary:short};
}
export function presentationReasons(field:SummaryField){
  // topic이 없던 과거 계약의 회귀 사례는 의미 검사만 유지한다.
  if(!field.topic)return [];
  // 시놉시스가 생성 길이 상한에 정확히 닿으면 문장 중간에 끊겼을 수 있다.
  if(field.topic==='synopsis'&&field.summary.trim().length>=180)return ['summary_not_compact' as const];
  if(field.topic==='synopsis'&&/^작품 소개 원문 일부: .+[.!?。]$/.test(field.summary)&&new RegExp(summaryPattern).test(field.summary))return [];
  const prose=/(?:습니다|입니다|합니다|됩니다|한다|된다|있다|없다|바랍니다)(?=[\s.,!?;:，。！？]|$)/.test(field.summary);
  return new RegExp(summaryPattern).test(field.summary.trim())&&!prose?[]:['summary_not_compact' as const];
}
// 의미를 바꾸지 않는 표기 차이만 중복으로 센다. 숫자·부정·적용 회차는 지우지 않는다.
export function summaryKey(field:SummaryField){
  const text=field.summary.normalize('NFKC').replace(/사용으로\s*인한/g,'사용으로').replace(/발생할\s*수\s*있음/g,'발생 가능').replace(/(소음|눈부심|시야\s*제한|가림)(?:이|가)\s*/g,'$1 ').replace(/\s|[·,.;：:]/g,'').replace(/소품(?:이|가)?가릴수있으나/g,'소품가림가능').replace(/(?:극|공연)(?:의)?이해(?:에는|에)?영향(?:이|을)?없음/g,'극이해영향없음');
  return JSON.stringify([field.category,field.topic,field.service,field.session,field.field,field.status,text]);
}
const atoms:Record<string,RegExp>={fog:/포그|안개/,dust:/먼지/,haze:/연무/,scent:/향/,smog:/매연/,motorcycle:/오토바이/,splash:/액체.*(?:튈|튀|튐)/,caption:/자막.*(?:불빛|빛)/,receiver:/수신기.*소음/,flash:/섬광/,gunshot:/총성/,loud:/큰\s*소리/,suicide:/자살/,blood:/유혈/};
function noticeSignature(field:SummaryField){
 if(!['stage_effects','content_warning'].includes(field.topic||''))return null;
 const kinds=Object.entries(atoms).filter(([,pattern])=>pattern.test(field.summary)).map(([key])=>key).sort();
 return kinds.length?JSON.stringify([field.category,field.topic,field.service,field.session,field.field,field.status,kinds]):null;
}
function qualifiers(text:string){
 return new Set([...(text.match(/\d+/g)||[]),...['접근성\\s*회차','가능|수\\s*있','없|않|불가','무해','호흡기','소량','앞쪽','뒤쪽','뒷쪽','전방','후방','중앙','개별','일부','전반부','후반부','이전','이후','전체','사전','필수','왼쪽','오른쪽','좌측','우측'].filter(pattern=>new RegExp(pattern).test(text))]);
}
// 같은 근거의 같은 주의사항만 비교한다. 더 구체적인 검토 통과 문구를 남기며 글은 재작성하지 않는다.
export function deduplicateFields(fields:SummaryField[]){
 const result:SummaryField[]=[];
 for(const field of fields){
  if(result.some(other=>summaryKey(other)===summaryKey(field)))continue;
  const castNames=(f:SummaryField)=>{
   if(f.category!=='performance'||f.topic!=='cast')return null;
   const match=f.summary.match(/^출연(?:\s*(?:배우|진))?\s*[:：]\s*([가-힣,\s]+)$/);
   return match?match[1]!.split(/\s*,\s*/).filter(Boolean):null;
  };
  const names=castNames(field);
  if(names){
   const index=result.findIndex(other=>{const otherNames=castNames(other);return otherNames&&
    (names.every(name=>otherNames.includes(name))||otherNames.every(name=>names.includes(name)))&&
    (field.citations.every(c=>other.citations.some(d=>d.evidenceId===c.evidenceId))||other.citations.every(c=>field.citations.some(d=>d.evidenceId===c.evidenceId)));});
   if(index>=0){if(names.length>castNames(result[index]!)!.length)result[index]=field;continue;}
  }
  const signature=noticeSignature(field),candidateQualifiers=qualifiers(field.summary);
  const index=signature?result.findIndex(other=>noticeSignature(other)===signature&&other.citations.some(c=>field.citations.some(d=>d.evidenceId===c.evidenceId))): -1;
  if(index>=0){
   const previous=result[index]!,previousQualifiers=qualifiers(previous.summary);
   if([...previousQualifiers].every(q=>candidateQualifiers.has(q))&&field.summary.length>=previous.summary.length){result[index]=field;continue;}
   if([...candidateQualifiers].every(q=>previousQualifiers.has(q))&&previous.summary.length>=field.summary.length)continue;
  }
  result.push(field);
 }
 return result;
}
