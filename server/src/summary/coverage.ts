import type {SummaryField,SummaryInput} from './contract.js';
import {topicPatterns} from './topics.js';
import {performanceNoticePatterns} from './presentation.js';
import {headingOnly} from './evidence.js';
export interface CoverageRequirement {evidenceId:string;topic:'schedule'|'support'|'noise'|'interpreter_position'|'occlusion'|'priority_booking'|'contact'|'mobility'|'service'|'performance'|'application_link';serviceTopic?:string;requiredNumbers?:string[];requiredTerms?:string[]}
export function isScheduleQuote(quote:string){
  return /접근성\s*회차/.test(quote)&&/\d+월|\d+[./]\d+/.test(quote)&&
    (/접근성\s*회차로\s*운영|접근성\s*회차\s*[:：]/.test(quote)||!/우선\s*예매|신청|접수|마감|기한/.test(quote));
}
// 독립 제목과 바로 이어지는 본문이 분리된 경우에만 기본정보의 근거를 누락 점검에 포함한다.
export function basicInformationRequirements(input:SummaryInput):CoverageRequirement[]{
  const result:CoverageRequirement[]=[];
  const heading=(text:string)=>{
    const title=text.replace(/^[\s■□◆◇●•〈《\[【]+|[\s〉》\]】:：]+$/g,'');
    if(/^(?:시놉시스|줄거리|작품\s*소개|공연\s*소개)$/.test(title))return 'synopsis';
    if(/^(?:캐스팅|출연진|출연|제작진|스태프|만드는\s*사람들)$/.test(title))return 'cast';
    return null;
  };
  for(const [index,e] of input.evidence.entries()){
    const topic=heading(e.quote);if(!topic||e.needsReview)continue;
    for(const next of input.evidence.slice(index+1,index+7)){
      if(next.materialId!==e.materialId||next.method!==e.method||heading(next.quote))break;
      if(e.method==='ocr'&&e.box&&next.box&&(next.box.y<e.box.y||next.box.y-e.box.y>500))break;
      if(next.needsReview||headingOnly(next.quote)||next.quote.trim().length<4)continue;
      if(Object.values(performanceNoticePatterns).some(pattern=>pattern.test(next.quote)))break;
      result.push({evidenceId:next.id,topic:'performance',serviceTopic:topic});break;
    }
  }
  return result;
}
// OCR 제목 주변의 실제 원문과 좌표를 보존한다. 제목만으로 내용을 만들지 않는다.
export function basicInformationOcrEvidence(input:SummaryInput){
  const selected=new Set<string>();
  for(const requirement of basicInformationRequirements(input)){
    const index=input.evidence.findIndex(e=>e.id===requirement.evidenceId),body=input.evidence[index];
    if(!body||body.method!=='ocr'||!body.box)continue;
    const previous=input.evidence[index-1],top=previous?.materialId===body.materialId&&previous.box?previous.box.y:body.box.y;
    for(const e of input.evidence.slice(Math.max(0,index-1),index+40)){
      if(e.materialId!==body.materialId||e.method!=='ocr'||!e.box||e.box.y<top)continue;
      if(e.box.y-top>900)break;
      selected.add(e.id);
    }
  }
  return input.evidence.filter(e=>selected.has(e.id));
}
// 날짜와 시간을 묶어 비교한다. 15:00과 15시를 같게 보되 다른 날짜의 시간과 바꾸지 않는다.
export function scheduleFacts(text:string){
  const dates=[...text.matchAll(/(?:\d{4}\s*(?:년|[./])\s*)?(\d{1,2})\s*(?:월|[./])\s*(\d{1,2})\s*(?:일|\.)?(?!\d)/g)],facts:string[]=[];
  for(const [i,date] of dates.entries()){
    const day=`${Number(date[1])}/${Number(date[2])}`;facts.push('date:'+day);
    const after=text.slice(date.index!+date[0].length,dates[i+1]?.index??text.length);
    for(const time of after.matchAll(/(?:(오전|오후)\s*)?(\d{1,2})\s*(?:시(?:\s*(\d{1,2})\s*분?)?|:\s*(\d{2}))/g)){
      let hour=Number(time[2]);if(time[1]==='오후'&&hour<12)hour+=12;if(time[1]==='오전'&&hour===12)hour=0;
      facts.push(`time:${day}@${hour}:${Number(time[3]||time[4]||0)}`);
    }
  }
  return facts;
}
export function coverageRequirements(input:SummaryInput):CoverageRequirement[]{
  return [...basicInformationRequirements(input),...input.evidence.flatMap(e=>{
    if(e.needsReview||headingOnly(e.quote))return [];
    const topics:CoverageRequirement['topic'][]=[];
    if(isScheduleQuote(e.quote))topics.push('schedule');
    if(/(?:음성\s*해설|수어|자막|터치\s*투어|이동\s*지원)/.test(e.quote)&&/이용|제공|가능/.test(e.quote))topics.push('support');
    if(/소음/.test(e.quote))topics.push('noise');
    if(/수어통역사/.test(e.quote)&&/동선|이동|사이드|측면/.test(e.quote))topics.push('interpreter_position');
    if(/가림|가릴/.test(e.quote))topics.push('occlusion');
    if(/우선\s*예매/.test(e.quote)&&/장애인|접근성/.test(e.quote))topics.push('priority_booking');
    if(/콜센터|연락처|문의\s*전화|(?:문의|예약).{0,40}(?:010[-. ]\d{3,4}[-. ]\d{4}|\d{4}[-.]\d{4})/.test(e.quote))topics.push('contact');
    if(/신청|접수|지원/.test(e.quote)&&/https?:\/\/[^\s]+/.test(e.quote))topics.push('application_link');
    if(/이동\s*지원|동행\s*지원|시각장애.*인솔/.test(e.quote))topics.push('mobility');
    const results:CoverageRequirement[]=topics.map(topic=>({evidenceId:e.id,topic}));
    // 회차와 문의는 분류 이름만 생겼다고 충족으로 보지 않는다.
    const schedule=results.find(r=>r.topic==='schedule');
    if(schedule)schedule.requiredTerms=scheduleFacts(e.quote);
    const contact=results.find(r=>r.topic==='contact');
    if(contact)contact.requiredTerms=(e.quote.match(/(?:\d{2,4}[- ]\d{3,4}[- ]\d{4}|\d{4}[- ]\d{4})/g)||[]).map(phone=>phone.replace(/\D/g,''));
    const link=results.find(r=>r.topic==='application_link');
    if(link)link.requiredTerms=(e.quote.match(/https?:\/\/[^\s<>()]+/g)||[]);
    const priority=results.find(r=>r.topic==='priority_booking');
    if(priority){priority.requiredNumbers=(e.quote.match(/\d+/g)||[]).map(n=>String(Number(n)));priority.requiredTerms=[...(/접근성\s*회차/.test(e.quote)?['접근성회차']:[]),...(/장애인/.test(e.quote)?['장애인']:[]),...Array.from(e.quote.matchAll(/[가-힣A-Za-z]+\s*홈페이지/g),m=>m[0].replace(/\s/g,''))];}
    if(/이용|제공|가능|대여|비치|운영/.test(e.quote))for(const key of ['audio_description','touch_tour','large_print','braille','guided_walk','tactile_material','audio_guide','vehicle_support','access_desk','accessible_route','smart_glasses','sensory_kit','guide_dog','wheelchair','color_glasses','high_contrast','text_resize','olfactory_material','relaxed_performance','sensory_map_bright','sensory_map_dark']){
      if(topicPatterns[key]!.test(e.quote))results.push({evidenceId:e.id,topic:'service',serviceTopic:key});
    }
    for(const key of ['synopsis','cast','pricing','directions'])if(topicPatterns[key]!.test(e.quote))results.push({evidenceId:e.id,topic:'performance',serviceTopic:key});
    if(/^(?:[-■]\s*)?(?:극작|작가|연출|윤색|안무|음악|무대미술|조명|의상|제작진|스태프)\s*[:：]\s*\S/.test(e.quote))results.push({evidenceId:e.id,topic:'performance',serviceTopic:'cast'});
    for(const [key,pattern] of Object.entries(performanceNoticePatterns)){
      if(key==='stage_effects'&&topics.includes('noise')||key==='seat_view'&&topics.some(t=>t==='interpreter_position'||t==='occlusion'))continue;
      if(pattern.test(e.quote))results.push({evidenceId:e.id,topic:'performance',serviceTopic:key});
    }
    return results;
  })];
}
export function missingCoverage(requirements:CoverageRequirement[],fields:SummaryField[]){
  return requirements.filter(r=>!fields.some(f=>{
    if(!f.citations.some(c=>c.evidenceId===r.evidenceId))return false;
    const text=f.summary.replace(/\s/g,'');
    switch(r.topic){
      case 'schedule':{
        if(f.category!=='sessions'||f.field!=='schedule')return false;
        const facts=fields.filter(other=>other.category==='sessions'&&other.field==='schedule'&&other.citations.some(c=>c.evidenceId===r.evidenceId)).flatMap(other=>scheduleFacts(other.summary));
        return (r.requiredTerms||[]).every(fact=>facts.includes(fact));
      }
      case 'support':return f.field==='support';
      case 'noise':return f.field==='notice'&&/소음/.test(text);
      case 'interpreter_position':return f.field==='notice'&&/수어통역사/.test(text)&&/동선|이동|사이드|측면|무대옆/.test(text);
      case 'occlusion':return f.field==='notice'&&/가림|가려|가릴|보이지않/.test(text);
      case 'priority_booking':{
        if(f.category!=='application'||!/우선예매/.test(text))return false;
        const combined=fields.filter(other=>other.category==='application'&&other.citations.some(c=>c.evidenceId===r.evidenceId)).map(other=>other.summary).join(' '),normalized=combined.replace(/\s/g,''),nums=(combined.match(/\d+/g)||[]).map(n=>String(Number(n)));
        return (r.requiredNumbers||[]).every(n=>nums.includes(n))&&(r.requiredTerms||[]).every(term=>normalized.includes(term));
      }
      case 'contact':return f.category==='contact'&&(r.requiredTerms||[]).every(phone=>fields.filter(other=>other.category==='contact'&&other.citations.some(c=>c.evidenceId===r.evidenceId)).some(other=>other.summary.replace(/\D/g,'').includes(phone)));
      case 'application_link':return (r.requiredTerms||[]).every(url=>fields.some(other=>other.citations.some(c=>c.evidenceId===r.evidenceId)&&other.summary.includes(url)));
      case 'mobility':return f.category==='mobility'&&/이동지원|동행|인솔/.test(text);
      case 'service':return f.field==='support'&&(f.topic===r.serviceTopic||f.service===r.serviceTopic||!f.topic&&(r.serviceTopic==='guided_walk'?f.category==='mobility'&&/이동지원|동행|인솔|보행/.test(text):topicPatterns[r.serviceTopic||'']?.test(f.summary)));
      case 'performance':return f.category==='performance'&&f.topic===r.serviceTopic||f.field==='notice'&&f.category!=='performance'&&!!performanceNoticePatterns[r.serviceTopic||'']?.test(f.summary);
    }
  }));
}
