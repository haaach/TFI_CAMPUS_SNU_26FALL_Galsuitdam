import {categoryTopics,performanceTopics,type SummaryField} from './contract.js';
import {noticeTopic,performanceNoticePatterns} from './presentation.js';
export const topicPatterns:Record<string,RegExp>={
  color_glasses:/색약\s*보조\s*안경/,
  high_contrast:/고대비/,
  text_resize:/글자\s*(확대|축소|크기\s*조절)/,
  light_warning:/강한\s*빛|불빛|섬광|눈부심/,
  olfactory_material:/후각\s*자료/,
  relaxed_performance:/편안한\s*공연|릴랙스드|릴렉스드/,
  sensory_map_bright:/감각\s*지도.{0,30}밝|밝.{0,30}감각\s*지도/,
  sensory_map_dark:/감각\s*지도.{0,30}어두|어두.{0,30}감각\s*지도/,

  audio_description:/음성\s*해설|화면\s*해설/,large_print:/큰\s*글씨|대활자|확대\s*자료/,braille:/점자/,
  guided_walk:/안내\s*보행|동행|인솔|이동\s*지원|접근성\s*(매니저|스태프)/,
  touch_tour:/터치\s*투어/,tactile_material:/촉각\s*자료|촉각\s*지도|점자\s*지도/,
  audio_guide:/사전\s*(안내|소개).*음성|음성.*사전\s*(안내|소개)|오디오\s*가이드/,
  vehicle_support:/셔틀|차량\s*(이동\s*)?지원|픽업/,access_desk:/접근성\s*(테이블|데스크|안내소)/,
  accessible_route:/접근\s*가능한?\s*경로|보행\s*경로|무장애\s*(경로|동선)/,
  smart_glasses:/스마트\s*글라스/,sensory_warning:/강한\s*빛|불빛|섬광|소음|매연|포그|감각\s*자극|가림|시야\s*제한/,
  sensory_kit:/감각\s*상자|감각\s*교구/,guide_dog:/안내견/,wheelchair:/휠체어/,
  sessions:/접근성\s*회차|배리어프리\s*(회차|공연)/,contact:/문의|연락처|콜센터|전화|\d{4}[-. ]\d{4}|\d{2,4}[-. ]\d{3,4}[-. ]\d{4}/,
  application:/신청|접수|예약|우선\s*예매|마감/,synopsis:/시놉시스|줄거리|작품\s*소개|공연\s*소개/,
  cast:/캐스팅|출연|배역/,pricing:/가격|할인|증빙|\d[\d,]*\s*원/,
  directions:/오시는\s*길|주소|주차|지하철|출구|하차/,basic:/공연|관람|기간|장소|러닝\s*타임/
};
Object.assign(topicPatterns,performanceNoticePatterns);
const performance=new Set<string>(performanceTopics);
export function validTopic(field:SummaryField,source:string,context=source){
  if(!field.topic)return true; // 이전 버전 클라이언트·회귀 사례 호환
  if(!categoryTopics[field.category].includes(field.topic))return false;
  if(!['sessions','contact','application',...performance].includes(field.topic)&&field.service&&field.service!=='other'&&field.service!==field.topic)return false;
  if(performance.has(field.topic)!==(field.category==='performance'))return false;
  if(field.topic==='synopsis'&&noticeTopic(field.summary))return false;
  if(performanceNoticePatterns[field.topic]&&!performanceNoticePatterns[field.topic]!.test(context))return false;
  // 작품 본문·배역 이름에는 '시놉시스/캐스팅' 제목이 반복되지 않을 수 있다.
  // 공연정보 분류의 의미는 전체 문맥을 받는 별도 검토에서 판정한다.
  if(!performance.has(field.topic)&&!topicPatterns[field.topic]?.test(source))return false;
  if(field.service&&field.service!=='other'&&!topicPatterns[field.service]?.test(source))return false;
  // 복합 서비스 안내를 통째로 한 서비스의 요약으로 표시하지 않는다.
  if(field.field==='support'&&field.topic!=='sessions'&&!performance.has(field.topic)){
    if(['audio_description','touch_tour','guided_walk'].includes(field.topic)&&/수어|자막/.test(field.summary))return false;
    const named=Object.entries(topicPatterns).filter(([key,re])=>!['sessions','contact','application','basic','synopsis','cast','pricing','directions','sensory_warning'].includes(key)&&re.test(field.summary));
    if(named.some(([key])=>key!==field.topic&&!(field.topic==='sensory_warning'&&key==='light_warning')))return false;
  }
  return true;
}
