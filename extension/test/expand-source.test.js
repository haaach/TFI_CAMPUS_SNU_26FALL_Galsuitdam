import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function fixture({opens=true,buttonPresent=true,initiallyOpen=false,label='상품 상세 더보기'}={}){
  let clicks=0,ticks=0;
  const parent={clientHeight:initiallyOpen?2000:400,scrollHeight:2000,scrollTop:600,parentElement:null};
  const button={textContent:label,disabled:false,click(){clicks++;}};
  parent.querySelectorAll=()=>buttonPresent?[button]:[];
  const el={parentElement:parent,getBoundingClientRect:()=>({width:800,height:2000})};
  const context={document:{body:{},documentElement:{}},getComputedStyle:()=>({overflowY:'hidden'}),
    setTimeout(fn){ticks++;if(opens&&clicks&&ticks>=6)parent.clientHeight=2000;fn();}};
  vm.runInNewContext(readFileSync(new URL('../expand-source.js',import.meta.url),'utf8'),context);
  return {api:context.PerformanceSourceExpansion,el,parent,getClicks:()=>clicks,getTicks:()=>ticks};
}
test('실제 더보기 버튼을 누른 뒤 애니메이션·전체 높이 반영을 기다린다',async()=>{
  const f=fixture();assert.equal(f.getClicks(),0);
  const r=await f.api.expand(f.el,()=>true);
  assert.equal(r.expanded,true);assert.equal(f.getClicks(),1);assert.equal(f.parent.clientHeight,2000);
  assert.equal(f.parent.scrollTop,0);assert.ok(f.getTicks()>=9);
});
test('NOL의 필수 확인 사항과 할인정보 더보기를 자동으로 연다',async()=>{
  for(const label of ['필수 확인 사항 더보기','할인정보 더보기']){
    const f=fixture({label});const result=await f.api.expand(f.el,()=>true);
    assert.equal(result.expanded,true);assert.equal(f.getClicks(),1);
  }
});
test('같은 영역의 다른 부분만 잘린 경우 현재 원문은 펼치기를 요구하지 않는다',async()=>{
  const f=fixture({buttonPresent:false});f.parent.getBoundingClientRect=()=>({top:100,height:400});
  assert.equal(f.api.clippedAncestors(f.el,[{y:150,height:30}]).length,0);
  assert.equal(f.api.clippedAncestors(f.el,[{y:490,height:30}]).length,1);
  assert.equal(f.api.clippedAncestors(f.el,[{y:150,height:30},{y:510,height:30}]).length,1);
});
test('이미 전체 이미지가 펼쳐져 있으면 더보기 버튼을 다시 누르지 않는다',async()=>{
  const f=fixture({initiallyOpen:true});const r=await f.api.expand(f.el,()=>true);
  assert.equal(r.expanded,false);assert.equal(f.getClicks(),0);
});
test('클릭 후에도 높이가 잘려 있으면 성공으로 응답하지 않는다',async()=>{
  const f=fixture({opens:false});const r=await f.api.expand(f.el,()=>true);
  assert.equal(r.error,'expand_failed');assert.equal(f.getClicks(),1);
});
test('더보기 버튼을 식별하지 못하면 스타일을 강제로 바꾸지 않는다',async()=>{
  const f=fixture({buttonPresent:false});const r=await f.api.expand(f.el,()=>true);
  assert.equal(r.error,'expand_unavailable');assert.equal(f.parent.clientHeight,400);assert.equal(f.parent.scrollTop,600);
});
test('펼치는 중 문서·근거가 무효화되면 중단한다',async()=>{
  const f=fixture();const r=await f.api.expand(f.el,()=>f.getTicks()<2);
  assert.equal(r.error,'source_changed');assert.equal(f.getClicks(),1);
});
