export const categories = [
  ['mobility', '이동지원', '↗', /휠체어|이동지원|이동 지원|보행|안내견|동행지원|동행 지원/],
  ['contact', '문의처', '☎', /문의|연락처|전화|콜센터|\d{2,4}[-. ]\d{3,4}[-. ]\d{4}|\b\d{4}[-.]\d{4}\b/],
  ['sessions', '접근성 회차', '▣', /접근성\s*회차|음성\s*해설|터치\s*투어|사전\s*소개|자막\s*해설|수어|배리어프리/],
  ['application', '신청 방법·마감', '☷', /신청|접수|예약|우선\s*예매|마감|인원 제한/]
];

const phone=/\d{2,4}[-. ]\d{3,4}[-. ]\d{4}|\b\d{4}[-.]\d{4}\b/;
function sameImage(a,b){return a.method==='ocr'&&b.method==='ocr'&&a.materialId&&a.materialId===b.materialId&&a.box&&b.box;}
function attachContext(anchor,category,evidence){
  if(anchor.method!=='ocr'||!anchor.box)return anchor;
  let related=[];
  if(category==='contact'&&phone.test(anchor.quote)){
    related=evidence.filter(e=>{
      if(e===anchor||!sameImage(anchor,e)||phone.test(e.quote))return false;
      const a=anchor.box,b=e.box,overlap=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
      const gap=a.x-b.x-b.width;
      return overlap>=Math.min(a.height,b.height)*.5&&gap>=-2&&gap<=Math.max(a.height,b.height)*4;
    }).sort((a,b)=>b.box.x-a.box.x).slice(0,1);
  }else if(category==='sessions'&&!/\d/.test(anchor.quote)){
    related=evidence.filter(e=>{
      if(e===anchor||!sameImage(anchor,e)||!/^\s*\d{1,4}[.월/-]/.test(e.quote))return false;
      const a=anchor.box,b=e.box,gap=b.y-a.y-a.height;
      const overlap=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
      return gap>=0&&gap<=Math.max(a.height,b.height)*2&&overlap>Math.min(a.width,b.width)*.5;
    }).sort((a,b)=>a.box.y-b.box.y).slice(0,1);
  }
  if(!related.length)return anchor;
  const parts=category==='contact'?[...related,anchor]:[anchor,...related];
  return {...anchor,quote:parts.map(e=>e.quote).join('\n'),parts,needsReview:parts.some(e=>e.needsReview)};
}

// 발췌형 요약: 날짜나 서비스의 관계를 추론하거나 다른 출처의 조건을 합치지 않는다.
export function summarize(evidence, materials) {
  const scope = materials.filter(m => m.status === 'processed').map(m => m.id);
  return categories.map(([id, title, icon, pattern]) => {
    const items = evidence.filter(e => pattern.test(e.quote)).map(e=>attachContext(e,id,evidence));
    if(id==='contact')items.sort((a,b)=>Number(phone.test(b.quote))-Number(phone.test(a.quote)));
    return {id, title, icon, status: items.length ? 'found' : scope.length ? 'not_found' : 'unknown',
      scope, items};
  });
}

// 정리 실패 시 발췌를 정상 요약으로 표시하지 않는다.
export function buildCards(evidence,materials,result=null,phase='fallback',failureReason=''){
  const raw=summarize(evidence,materials);
  return raw.map(card=>{
    if(!result)return {...card,status:'unknown',mode:phase,summaryItems:[],limitation:phase==='pending'?'접근성 정보를 정리하고 있습니다.':`요약을 완료하지 못했습니다. ${failureReason?failureReason+' ':''}아래는 정리하지 못한 원문 안내입니다.`};
    const fields=result.fields.filter(f=>f.category===card.id),ids=new Set(fields.flatMap(f=>f.evidenceIds));
    const sources=fields.flatMap(f=>{
      const refs=evidence.filter(e=>f.evidenceIds.includes(e.id));
      if(refs.length>1&&refs.length<=8&&refs.every(e=>e.method==='ocr'&&e.locator.token===refs[0].locator.token))return [{...refs[0],quote:refs.map(e=>e.quote).join('\n'),parts:refs}];
      return refs;
    });
    const uncertain=result.analysisStatus==='partial'||!card.scope.length||(!fields.length&&card.items.length>0);
    return {...card,mode:'summary',summaryItems:fields,
      status:fields.some(f=>f.status==='conflict')?'conflict':fields.length?'found':uncertain?'unknown':'not_found',
      items:sources,
      limitation:null,
      additionalSources:card.items.flatMap(e=>e.parts||[e]).filter(e=>!ids.has(e.id))};
  });
}
