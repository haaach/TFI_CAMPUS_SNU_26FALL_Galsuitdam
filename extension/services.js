// 전체 분류 목록. 개인별 표시 순서는 preferences.js에서 적용한다.
export const services=[
  ["color_glasses","색약 보조 안경",/색약\s*보조\s*안경/],
  ["high_contrast","고대비",/고대비/],
  ["text_resize","글자 확대 축소",/글자\s*(확대|축소|크기\s*조절)/],
  ["light_warning","큰자극(강한빛 주의)",/강한\s*빛|불빛|섬광|눈부심/],
  ["olfactory_material","후각 자료",/후각\s*자료/],
  ["relaxed_performance","편안한 공연",/편안한\s*공연|릴랙스드|릴렉스드/],
  ["sensory_map_bright","감각지도(밝은)",/감각\s*지도.{0,30}밝|밝.{0,30}감각\s*지도/],
  ["sensory_map_dark","감각지도(어두운)",/감각\s*지도.{0,30}어두|어두.{0,30}감각\s*지도/],

  ['audio_description','음성해설·화면해설',/음성\s*해설|화면\s*해설/],
  ['large_print','큰글씨',/큰\s*글씨|대활자/],['braille','점자',/점자/],
  ['guided_walk','안내 보행 지원',/안내\s*보행|동행|인솔|이동\s*지원|접근성\s*(매니저|스태프)/],
  ['touch_tour','터치투어',/터치\s*투어/],['tactile_material','촉각 자료',/촉각\s*(자료|지도)/],
  ['audio_guide','사전 안내 자료(음성)',/사전\s*(안내|소개).*음성|음성.*사전\s*(안내|소개)|오디오\s*가이드/],
  ['vehicle_support','차량 이동 지원',/셔틀|차량\s*(이동\s*)?지원|픽업/],
  ['access_desk','접근성 테이블',/접근성\s*(테이블|데스크|안내소)/],
  ['accessible_route','접근 가능한 경로 안내',/접근\s*가능한?\s*경로|보행\s*경로|무장애\s*(경로|동선)/],
  ['smart_glasses','스마트글라스',/스마트\s*글라스/],
  ['sensory_warning','감각 자극 주의',/강한\s*빛|불빛|섬광|소음|매연|포그|감각\s*자극|가림|시야\s*제한/],
  ['sensory_kit','감각 상자',/감각\s*상자|감각\s*교구/],['guide_dog','안내견 동반',/안내견/],
  ['wheelchair','휠체어 이용',/휠체어/],['sessions','공통 접근성 회차',/접근성\s*회차|배리어프리/],
  ['contact','공통 문의처',/문의|연락처|콜센터|전화|\d{4}-\d{4}|\d{2,4}[-. ]\d{3,4}[-. ]\d{4}/],
  ['application','공통 신청·우선예매',/신청|접수|예약|우선\s*예매|마감/]
].map(([id,title,pattern])=>({id,title,pattern,section:'access'}));
for(const item of services)if(['audio_description','large_print','braille','touch_tour','tactile_material','audio_guide','vehicle_support','access_desk','accessible_route','smart_glasses','sensory_warning','sensory_kit','wheelchair'].includes(item.id))item.pictogram=`assets/pictograms/${item.id}.png`;
export const performanceTopics=[
  ['synopsis','작품 소개·시놉시스',/시놉시스|줄거리|작품\s*소개|공연\s*소개/],
  ['cast','출연진·제작진',/캐스팅|출연|배역|제작진|스태프|연출|안무/],['pricing','가격 및 할인 안내',/가격|할인|증빙/],
  ['schedule','공연 일정',/공연\s*(기간|일정|일시)|공연일/],
  ['runtime','공연 시간·인터미션',/러닝\s*타임|인터미션|휴식\s*시간|소요/],
  ['age','관람 연령',/관람\s*연령|세\s*이상|출생자|미취학/],
  ['venue','공연 장소',/공연\s*장소|공연장/],
  ['directions','오시는 길',/오시는\s*길|주소|주차|지하철|출구|하차/],
  ['parking','주차 안내',/주차|차량\s*진입\s*통제/],
  ['facilities','공연장 시설·이용 시간',/매표소|로비|엘리베이터|화장실|물품\s*보관|아트숍|층간/],
  ['ticket_pickup','예매·티켓 수령',/티켓|수령|신분증|예매번호/],
  ['admission','입장·퇴장·재입장',/입장|퇴장|재입장/],
  ['booking_policy','취소·환불·변경',/취소|환불|변경|양도/],
  ['stage_effects','빛·소리·연무 등 연출 주의',/섬광|눈부심|소음|큰\s*소리|총성|포그|먼지|매연|연무|액체/],
  ['content_warning','민감한 소재·표현',/자살|유혈|폭력|성폭력|민감한\s*소재/],
  ['seat_view','좌석·무대 시야 안내',/시야|가림|가릴|수어\s*통역사/],
  ['basic','공연 기본 안내',/공연\s*(기간|시간|장소)|관람\s*연령|러닝\s*타임/]
].map(([id,title,pattern])=>({id,title,pattern,section:'performance'}));
export const allTopics=[...services,...performanceTopics];
export const topicIds=new Set(allTopics.map(t=>t.id));
export const cleanDisplay=text=>text.replace(/^\s*[■□◆◇●•]+\s*/gm,'').replace(/^\s*[-–]\s+(?=[가-힣A-Za-z])/gm,'').trim();
function topicOf(field){
  if(['contact','application','sessions'].includes(field.topic)&&topicIds.has(field.service))return field.service;
  if(topicIds.has(field.topic))return field.topic;
  if(topicIds.has(field.service))return field.service;
  return field.category==='mobility'?'guided_walk':field.category==='performance'?'basic':field.category;
}
export function buildServiceCards(evidence,materials,result,phase='pending'){
  const noticeTopic=field=>field.category!=='performance'&&field.field==='notice'?['seat_view','stage_effects','content_warning'].find(id=>performanceTopics.find(t=>t.id===id).pattern.test(field.summary)):null;
  return allTopics.map(topic=>{
    const seen=new Set();
    const fields=(result?.fields||[]).filter(f=>topicOf(f)===topic.id||noticeTopic(f)===topic.id).filter(f=>{
      const text=f.summary.normalize('NFKC').replace(/사용으로\s*인한/g,'사용으로').replace(/발생할\s*수\s*있음/g,'발생 가능').replace(/(소음|눈부심|시야\s*제한|가림)(?:이|가)\s*/g,'$1 ').replace(/\s|[·,.;：:]/g,'');
      const key=JSON.stringify([f.service,f.session,f.field,f.status,text]);if(seen.has(key))return false;seen.add(key);return true;
    });
    const ids=new Set(fields.flatMap(f=>f.evidenceIds));
    const linked=evidence.filter(e=>ids.has(e.id));
    const raw=evidence.filter(e=>topic.pattern.test(e.quote));
    return {...topic,summaryItems:fields,items:linked,additionalSources:raw.filter(e=>!ids.has(e.id)),
      status:fields.some(f=>f.status==='conflict')?'conflict':fields.length?'found':phase==='pending'?'pending':raw.length?'unknown':'not_found'};
  });
}
// 같은 자료의 인용을 묶는다. HTML은 첫 근거로 이동하고, OCR은 묶음을 읽는다.
export function sourceGroups(card){
  const seen=new Set(),groups=[];
  for(const item of [...card.items,...(card.additionalSources||[])])for(const e of item.parts||[item]){
    if(e.id&&seen.has(e.id))continue;if(e.id)seen.add(e.id);
    const previous=groups.at(-1);
    if(previous&&e.materialId&&previous.materialId===e.materialId)previous.parts.push(e);
    else groups.push({materialId:e.materialId,parts:[e]});
  }
  return groups;
}
// 각 요약이 실제 인용한 근거만 연결한다. 같은 주제의 미인용 원문을 끼워 넣지 않는다.
export function isSourceHeading(quote){
  const text=cleanDisplay(quote).replace(/^[〈《\[【]\s*|\s*[〉》\]】]$/g,'').replace(/[：:]\s*$/,'').trim();
  return /^(?:주요\s*안내|시설\s*(?:이용\s*)?안내|오시는\s*길|교통\s*안내|접근성(?:\s*(?:회차|서비스))?(?:\s*안내)?|공연\s*소개|작품\s*소개|시놉시스|줄거리|출연진|캐스팅|가격\s*(?:및\s*)?할인(?:\s*안내)?|할인\s*안내|예매\s*안내|문의(?:처|\s*안내)?)$/.test(text);
}
export function summarySources(card,field){
  const ids=new Set(field.citations?.map(c=>c.evidenceId)||field.evidenceIds||[]);
  const seen=new Set(),groups=[];
  for(const e of (card.items||[]).flatMap(item=>item.parts||[item])){
    if(!ids.has(e.id)||seen.has(e.id)||isSourceHeading(e.quote))continue;seen.add(e.id);
    const previous=groups.at(-1),last=previous?.parts.at(-1),a=last?.sourceContext,b=e.sourceContext;
    const adjacent=last?.method==='html'&&e.method==='html'&&previous.parts.length<64&&a?.flowId&&a.flowId===b?.flowId&&Number.isInteger(a.order)&&b.order===a.order+1;
    if(previous&&e.materialId&&previous.materialId===e.materialId&&(last.method==='ocr'&&e.method==='ocr'||adjacent))previous.parts.push(e);
    else groups.push({materialId:e.materialId,parts:[e]});
  }
  return groups;
}
export function ocrSections(lines){
  const result=[];
  for(const line of lines){
    const text=cleanDisplay(line.quote);
    if(/^(공연\s*소개|작품\s*소개|시놉시스|줄거리|출연진|캐스팅|가격\s*(및\s*)?할인(\s*안내)?|오시는\s*길|접근성\s*(회차|서비스|안내)(\s*안내)?)[：:]?$/.test(text))result.push({heading:text,parts:[]});
    else{
      if(!result.length||/^(시놉시스|줄거리|출연진?|캐스팅|가격|할인|오시는\s*길)\s*[:：]/.test(text)&&result.at(-1).parts.length)result.push({heading:null,parts:[]});
      result.at(-1).parts.push(text);
    }
  }
  return result;
}
