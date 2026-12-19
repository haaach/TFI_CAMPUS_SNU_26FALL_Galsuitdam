import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLoadingNarrator} from '../loading-narrator.js';
function setup(){let time=0,id=0;const tasks=new Map(),spoken=[];
 const narrator=createLoadingNarrator({clear(){},read(text){spoken.push(text);}},{now:()=>time,schedule(fn,delay){tasks.set(++id,{fn,at:time+delay});return id;},cancel(id){tasks.delete(id);}});
 function advance(ms){const end=time+ms;for(;;){const next=[...tasks].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;time=next[1].at;tasks.delete(next[0]);next[1].fn();}time=end;}
 narrator.start();return {narrator,advance,spoken};
}
test('빠른 단계는 합치고 의미 있는 단계와 완료를 짧게 알린다',()=>{
 const {narrator,advance,spoken}=setup();narrator.page('작품 제목');narrator.update('시작');narrator.update('이미지 확인');advance(300);
 narrator.update('핵심 정보 정리');advance(300);narrator.update('완료',true);advance(300);narrator.update('완료',true);advance(300);
 assert.deepEqual(spoken,['작품 제목. 이미지 확인','핵심 정보 정리','완료']);
});
test('키보드 탐색은 안내를 잠시 미루며 완료를 영구 억제하지 않는다',()=>{
 const {narrator,advance,spoken}=setup();narrator.update('분석 중');narrator.interact();advance(500);assert.deepEqual(spoken,[]);
 narrator.update('완료',true);advance(700);assert.deepEqual(spoken,['완료']);advance(60000);assert.equal(spoken.length,1);
});
test('같은 단계가 오래 걸리면 20초 후와 이후 30초마다 대기를 알린다',()=>{
 const {narrator,advance,spoken}=setup();narrator.update('이미지 확인');advance(19999);assert.deepEqual(spoken,['이미지 확인']);advance(301);
 assert.match(spoken.at(-1),/20초/);advance(30000);assert.match(spoken.at(-1),/50초/);narrator.update('일부 확인 완료',true);advance(100000);
 assert.equal(spoken.at(-1),'일부 확인 완료');assert.equal(spoken.length,4);
});
test('중단과 새 공연 시작은 이전 대기·완료 안내를 취소한다',()=>{
 const {narrator,advance,spoken}=setup();narrator.page('이전');narrator.update('진행');narrator.clear();advance(60000);assert.deepEqual(spoken,[]);
 narrator.start();narrator.page('현재');narrator.update('완료',true);advance(300);assert.deepEqual(spoken,['현재. 완료']);
});
test('늦은 작품명은 탐색 후에도 완료에 한 번만 포함된다',()=>{
 const {narrator,advance,spoken}=setup();narrator.interact();narrator.page('늦은 작품명');narrator.update('완료',true);advance(1200);
 assert.deepEqual(spoken,['늦은 작품명. 완료']);
});
test('명시적 원문·상태 읽기 직후에는 예약된 진행 문구를 보내지 않는다',()=>{
 const {narrator,advance,spoken}=setup();narrator.update('정리 중');narrator.manual();advance(20000);assert.deepEqual(spoken,[]);
 advance(10300);assert.match(spoken.at(-1),/아직 분석/);
});
