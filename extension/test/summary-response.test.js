import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateSummaryResponse} from '../summary-response.js';
import {buildCards} from '../summary.js';
const context={performanceId:'nol:1'},materials=[{id:'h',status:'processed'}];
const evidence=[{id:'e',materialId:'h',method:'html',quote:'음성해설 수신기 소음이 발생할 수 있습니다.',locator:{token:'original'}}];
const response=()=>({schemaVersion:'1',requestId:'r',performanceId:'nol:1',analysisStatus:'complete',rejectedCount:0,checkedMaterialIds:['h'],fields:[{id:'f',category:'sessions',service:'audio_description',session:null,field:'notice',summary:'음성해설 수신기 사용 시 소음이 발생할 수 있습니다.',status:'found',limitation:null,evidenceIds:['e'],citations:[{evidenceId:'e',quote:evidence[0].quote}]}]});
test('요약과 원문 근거는 분리하고 원문 이동은 기존 토큰으로만 연결한다',()=>{
  const data=validateSummaryResponse(response(),'r',context,evidence,materials);
  const card=buildCards(evidence,materials,data)[2];
  assert.equal(card.summaryItems[0].summary,data.fields[0].summary);
  assert.equal(card.items[0],evidence[0]);assert.equal(card.items[0].locator.token,'original');
});
test('오래된 응답·임의 근거·숫자·자료 범위·가짜 불일치를 거부한다',()=>{
  for(const alter of [r=>r.requestId='old',r=>r.fields[0].evidenceIds=['fake'],r=>r.fields[0].citations[0].quote='조작된 원문',r=>r.fields[0].summary+=' 2027년입니다.',r=>r.checkedMaterialIds=[],r=>r.fields[0].status='conflict']){
    const r=response();alter(r);assert.throws(()=>validateSummaryResponse(r,'r',context,evidence,materials));
  }
});
test('정리 전·실패 시 키워드 발췌를 발견한 요약으로 처리하지 않는다',()=>{
  for(const phase of ['pending','fallback']){
    const cards=buildCards(evidence,materials,null,phase);
    assert.ok(cards.every(c=>c.status==='unknown'&&c.summaryItems.length===0));
    assert.equal(cards[2].items[0],evidence[0]);
  }
});
test('검증 탈락 후보가 있어도 미사용 원문을 탈락으로 표시하지 않고 참고 자료로 보존한다',()=>{
  const r=response();r.analysisStatus='partial';r.rejectedCount=1;r.fields=[];
  const card=buildCards(evidence,materials,r)[2];
  assert.equal(card.status,'unknown');assert.equal(card.additionalSources[0],evidence[0]);assert.equal(card.limitation,null);
  assert.equal(card.unorganized,undefined);
});
test('검증 탈락이 없어도 요약에 쓰이지 않은 관련 원문을 보존한다',()=>{
  const r=response();r.fields=[];
  assert.equal(buildCards(evidence,materials,r)[2].additionalSources[0],evidence[0]);
});
test('기관명·번호의 요약이 생성되어도 원문 읽기에 묶인 기존 줄을 전달한다',()=>{
  const evidence=[{id:'org',materialId:'i',method:'ocr',quote:'별빛극단',locator:{token:'original'}},{id:'phone',materialId:'i',method:'ocr',quote:'0000-1111',locator:{token:'original'}}];
  const result={analysisStatus:'complete',rejectedCount:0,fields:[{category:'contact',summary:'일반 문의처는 별빛극단 0000-1111입니다.',status:'found',evidenceIds:['org','phone']}]};
  const card=buildCards(evidence,[{id:'i',status:'processed'}],result)[1];
  assert.deepEqual(card.items[0].parts,evidence);assert.equal(card.items[0].quote,'별빛극단\n0000-1111');
});
