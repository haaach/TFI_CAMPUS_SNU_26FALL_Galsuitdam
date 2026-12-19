import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../summary.js';
const materials=[{id:'html-0',status:'processed'}];
test('원문과 근거를 유지하고 서비스 조건을 만들어내지 않는다',()=>{
  const e={id:'e1',quote:'터치투어 사전 신청 필수, 인원 제한',materialId:'html-0'};
  const result=summarize([e],materials);
  assert.equal(result[2].items[0],e);assert.equal(result[3].items[0],e);
  assert.equal(result[0].status,'not_found');assert.deepEqual(result[0].scope,['html-0']);
});
test('자료를 처리하지 못하면 미발견으로 오인하지 않는다',()=>{
  assert.ok(summarize([],[{id:'image-0',status:'failed'}]).every(c=>c.status==='unknown'));
});
test('서로 다른 회차의 시간 차이를 불일치로 단정하지 않는다',()=>{
  const evidence=['음성해설 11월 28일 15시','음성해설 11월 29일 16시'].map(quote=>({quote}));
  const card=summarize(evidence,materials)[2];assert.equal(card.status,'found');assert.equal(card.items.length,2);
});
test('실제 NOL OCR처럼 분리된 기관명과 4-4 전화번호를 같은 행에서 연결한다',()=>{
  const e=(id,quote,x,y,width,height)=>({id,quote,method:'ocr',materialId:'image-1',box:{x,y,width,height},locator:{token:'image-1'}});
  const evidence=[e('a','문의 및 예매',390,1087,94,19),e('b','별빛극단',387,1112,97,31),e('c','0000-1111',496,1118,129,22),e('d','NOL',387,1153,56,25),e('e','0000-2222',496,1156,129,22)];
  const card=summarize(evidence,[{id:'image-1',status:'processed'}])[1];
  assert.equal(card.items[0].quote,'별빛극단\n0000-1111');assert.equal(card.items[1].quote,'NOL\n0000-2222');
  assert.equal(card.items[0].parts[1],evidence[2]);
});
test('접근성 회차 제목 아래 날짜를 보존하되 다른 이미지 날짜는 연결하지 않는다',()=>{
  const heading={quote:'〈접근성 회차〉',method:'ocr',materialId:'i',box:{x:365,y:1590,width:153,height:28}};
  const date={quote:'11.07.(토)-11.09.(월)',method:'ocr',materialId:'i',box:{x:365,y:1631,width:197,height:25}};
  assert.equal(summarize([heading,date],materials)[2].items[0].quote,'〈접근성 회차〉\n11.07.(토)-11.09.(월)');
  assert.equal(summarize([heading,{...date,materialId:'other'}],materials)[2].items[0],heading);
});
