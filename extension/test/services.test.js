import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildServiceCards,sourceGroups,cleanDisplay,ocrSections,isSourceHeading,summarySources} from '../services.js';
test('명시된 서비스 신청·연락처만 그 서비스에 모으고 공통 문의는 분리한다',()=>{
  const evidence=[{id:'a',quote:'음성해설 제공',materialId:'h'},{id:'b',quote:'음성해설 사전 신청 필수',materialId:'h'},{id:'c',quote:'일반 문의 0000-1111',materialId:'h'}];
  const result={fields:[{topic:'audio_description',service:'audio_description',summary:'음성해설 제공',evidenceIds:['a'],status:'found'},
    {topic:'application',category:'application',service:'audio_description',summary:'사전 신청 필수',evidenceIds:['b'],status:'found'},
    {topic:'contact',category:'contact',service:null,summary:'일반 문의 0000-1111',evidenceIds:['c'],status:'found'}]};
  const cards=buildServiceCards(evidence,[],result,'complete');
  assert.equal(cards.find(c=>c.id==='audio_description').summaryItems.length,2);
  assert.equal(cards.find(c=>c.id==='contact').summaryItems.length,1);
  assert.ok(!cards.find(c=>c.id==='audio_description').items.some(e=>e.id==='c'));
});
test('휠체어 이용·안내 보행·터치투어와 일반 공연정보를 각각 분리한다',()=>{
  const fields=['wheelchair','guided_walk','touch_tour','pricing','synopsis'].map((topic,i)=>({topic,service:topic,summary:topic,evidenceIds:[String(i)],status:'found'}));
  const cards=buildServiceCards([],[],{fields},'complete');
  for(const field of fields)assert.equal(cards.find(c=>c.id===field.topic).summaryItems.length,1);
  assert.equal(cards.find(c=>c.id==='pricing').section,'performance');
  assert.equal(cards.find(c=>c.id==='guided_walk').pictogram,undefined);
});
test('공연 상세정보는 연출·소재·시야·시설·입장·수령·환불 등을 별도 제목으로 제공한다',()=>{
 const topics=['stage_effects','content_warning','seat_view','facilities','admission','ticket_pickup','booking_policy','schedule','runtime','age','venue','parking'];
 const fields=topics.map((topic,i)=>({category:'performance',topic,summary:topic,evidenceIds:[String(i)],status:'found'}));
 const cards=buildServiceCards([],[],{fields},'complete');
 assert.equal(cards.find(c=>c.id==='synopsis').summaryItems.length,0);
 for(const topic of topics){const card=cards.find(c=>c.id===topic);assert.equal(card.section,'performance');assert.equal(card.summaryItems.length,1);}
});
test('서비스 주의사항도 공연 상세정보에서 찾을 수 있고 동일 문구는 반복하지 않는다',()=>{
 const field={category:'sessions',topic:'sensory_warning',service:null,session:null,field:'notice',summary:'접근성 회차 기기 소음 발생 가능',evidenceIds:['a'],status:'found'};
 const result={fields:[field,{...field,category:'performance',topic:'stage_effects',summary:'접근성 회차 기기 소음이 발생할 수 있음'}]};
 const cards=buildServiceCards([],[],result,'complete');
 assert.equal(cards.find(c=>c.id==='synopsis').summaryItems.length,0);
 assert.equal(cards.find(c=>c.id==='stage_effects').summaryItems.length,1);
 assert.equal(cards.find(c=>c.id==='sensory_warning').summaryItems.length,1);
});
test('미검토 원문은 정보 발견으로 표시하지 않고 같은 이미지 근거는 중복 없이 묶는다',()=>{
  const evidence=[{id:'a',materialId:'i',quote:'점자 제공',box:{y:100}},{id:'b',materialId:'i',quote:'점자 신청 안내',box:{y:500}}];
  const card=buildServiceCards(evidence,[],null,'fallback').find(c=>c.id==='braille');assert.equal(card.status,'unknown');
  const groups=sourceGroups({...card,items:[evidence[0]],additionalSources:evidence});assert.equal(groups.length,1);assert.equal(groups[0].parts.length,2);
  assert.equal(groups[0].parts[0].box.y,100);
});
test('낭독 장식만 정리하고 부정·숫자·시간·전화번호는 그대로 둔다',()=>{
  assert.equal(cleanDisplay('■ 문의 안내\n- 제공하지 않습니다. 11월 7일 19:30 · 0000-1111'),'문의 안내\n제공하지 않습니다. 11월 7일 19:30 · 0000-1111');
});
test('제목만 제외하며 제목 뒤 구체적 내용·전화번호·부정 문장은 유지한다',()=>{
 for(const text of ['■ 시설 안내','오시는 길','〈접근성 회차〉','【공연 소개】','문의처:'])assert.equal(isSourceHeading(text),true,text);
 for(const text of ['시설 안내: 엘리베이터 이용 가능','오시는 길\n지하철 2번 출구','문의처: 0000-1111','음성해설은 제공하지 않습니다.','음성해설 수신기 사용'])assert.equal(isSourceHeading(text),false,text);
});
test('원문 병합은 같은 자료·흐름의 연속 인용만 허용한다',()=>{
 const make=(id,order,flowId='flow',materialId='h')=>({id,method:'html',materialId,quote:'본문 '+id,sourceContext:{flowId,order}});
 const a=make('a',0),b=make('b',1),c=make('c',2);
 const groups=(items,ids)=>summarySources({items},{evidenceIds:ids});
 assert.equal(groups([a,b,c],['a','b','c']).length,1);
 assert.equal(groups([a,b,c],['a','c']).length,2);
 assert.equal(groups([a,make('b',1,'other')],['a','b']).length,2);
 assert.equal(groups([a,make('b',1,'flow','other')],['a','b']).length,2);
 assert.equal(groups([a,{...b,sourceContext:undefined}],['a','b']).length,2);
 const title={...b,quote:'시설 안내'};
 assert.deepEqual(groups([a,title,c],['a','b','c']).map(g=>g.parts.map(e=>e.id)),[['a'],['c']]);
});
test('OCR에 실제로 있는 짧은 제목만 문단 구분에 쓰고 본문 제목은 생성하지 않는다',()=>{
  const blocks=ocrSections(['공연 소개','작품 내용입니다.','시놉시스','기록되지 않은 목소리','가격 및 할인','전석 30,000원'].map(quote=>({quote})));
  assert.deepEqual(blocks.map(b=>b.heading),['공연 소개','시놉시스','가격 및 할인']);assert.equal(blocks[2].parts[0],'전석 30,000원');
  assert.equal(ocrSections([{quote:'시놉시스가 없는 이미지입니다.'}])[0].heading,null);
  const inline=ocrSections(['시놉시스: 작품 이야기','출연: 배우 이름','가격: 30,000원'].map(quote=>({quote})));
  assert.equal(inline.length,3);assert.equal(inline[2].parts[0],'가격: 30,000원');
});
