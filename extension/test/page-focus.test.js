import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../page-focus.js',import.meta.url),'utf8');
function handoffFixture(){
  let clock=0,focused=false,valid=true,moved=0;const events={},frames=[];
  const doc={hasFocus:()=>focused,addEventListener:(name,fn)=>events[name]=fn};
  const win={addEventListener:(name,fn)=>events[name]=fn,requestAnimationFrame:fn=>frames.push(fn)};
  const c={Date:{now:()=>clock}};vm.runInNewContext(code,c);
  const handoff=c.PerformancePageFocus.createHandoff(doc,win);
  return {events,handoff,setFocused:()=>focused=true,arm:()=>handoff.arm(()=>valid,()=>moved++),enter:()=>{focused=true;events.focus();},flush:()=>{while(frames.length)frames.shift()();},moved:()=>moved,expire:()=>clock=31000,invalidate:()=>valid=false};
}
test('브라우저가 본문 초점을 주기 전에는 기다리고 실제 진입 시 한 번만 이동한다',()=>{
  const f=handoffFixture();f.arm();f.events.focus();f.flush();assert.equal(f.moved(),0);
  f.enter();f.flush();assert.equal(f.moved(),1);f.enter();f.flush();assert.equal(f.moved(),1);
});
test('페이지에서 사용자가 클릭하거나 키를 누르면 예약된 이동을 취소한다',()=>{
  for(const type of ['pointerdown','keydown']){const f=handoffFixture();f.arm();f.enter();f.events[type]();f.flush();assert.equal(f.moved(),0);}
});
test('window focus 없이 본문 컨트롤 focusin만 발생해도 요청을 이어받는다',()=>{
  const f=handoffFixture();f.arm();
  f.setFocused();
  f.events.focusin();f.flush();assert.equal(f.moved(),1);
});
test('F6으로 영역 이동하는 키 이벤트가 대기 요청을 취소하지 않는다',()=>{
  const f=handoffFixture();f.arm();f.events.keydown({key:'F6'});f.enter();f.flush();assert.equal(f.moved(),1);
});
test('초점 진단은 이벤트 종류·시간·불리언 상태만 기록한다',()=>{
  const f=handoffFixture();f.arm();f.events.keydown({key:'F6'});
  const d=f.handoff.diagnostics();assert.equal(d.pending,true);
  assert.deepEqual(Object.keys(d.events[0]).sort(),['ms','pageHasFocus','pending','phase']);
  assert.ok(d.events.some(e=>e.phase==='region-key'));
});
test('만료·원문 변경·명시적 취소 후에는 뒤늦게 초점을 빼앗지 않는다',()=>{
  for(const change of ['expire','invalidate','cancel']){const f=handoffFixture();f.arm();if(change==='cancel')f.handoff.cancel();else f[change]();f.enter();f.flush();assert.equal(f.moved(),0);}
});
test('DOM 초점만 변경되고 페이지가 실제 초점을 받지 못하면 실패한다',()=>{
  const document={hasFocus:()=>false},root={};const el={isConnected:true,getRootNode:()=>root};root.activeElement=el;
  const c={document};vm.runInNewContext(code,c);
  assert.equal(c.PerformancePageFocus.focused(el),false);
  document.hasFocus=()=>true;assert.equal(c.PerformancePageFocus.focused(el),true);
  root.activeElement={};assert.equal(c.PerformancePageFocus.focused(el),false);
});
test('이미지 OCR 인용을 읽을 수 있는 텍스트로 제공하고 HTML로 실행하지 않는다',()=>{
  class El{
    constructor(tag){this.tag=tag;this.children=[];this.style={};this.attributes={};}
    setAttribute(k,v){this.attributes[k]=v;}append(...els){this.children.push(...els);}
    attachShadow(){return this.shadow=new El('shadow');}
  }
  const document={createElement:tag=>new El(tag),documentElement:new El('html')},c={document};vm.runInNewContext(code,c);
  const quote='문의처 00-0000-0000 <script>실행하지 않음</script>';
  const r=c.PerformancePageFocus.readingTarget({src:'https://example.test/image.png'},quote);
  assert.equal(r.text.textContent,`안내 이미지에서 OCR로 읽은 문구. ${quote}`);
  assert.equal(r.text.tabIndex,-1);assert.equal(document.documentElement.children[0],r.host);
  assert.equal(r.text.children.length,0);assert.equal(r.host.attributes['aria-hidden'],undefined);
});
test('워커는 같은 공연 탭을 활성화한 다음 읽기 요청을 전달한다',async()=>{
  let receive;const calls=[];
  const event={addListener(){}};
  const c={chrome:{action:{onClicked:event},runtime:{onConnect:event,onMessage:{addListener:fn=>receive=fn}},sidePanel:{onClosed:event},tabs:{onActivated:event,onUpdated:event,
    get:async()=>({id:4,windowId:2,url:'https://nol.yanolja.com/ticket/products/1'}),query:async()=>[{id:4}],
    update:async(id,data)=>calls.push(['activate',id,data.active]),sendMessage:async(id,m)=>{calls.push(['message',id,m.type,m.readSource]);return {ok:true};}}}};
  vm.runInNewContext(readFileSync(new URL('../worker.js',import.meta.url),'utf8'),c);
  const r=await new Promise(resolve=>receive({type:'FOCUS_PAGE',tabId:4,context:{pageUrl:'https://nol.yanolja.com/ticket/products/1'},readSource:true},{},resolve));
  assert.equal(r.ok,true);assert.deepEqual(calls,[['activate',4,true],['message',4,'PAGE',true]]);
  calls.length=0;
  const stale=await new Promise(resolve=>receive({type:'FOCUS_PAGE',tabId:4,context:{pageUrl:'https://nol.yanolja.com/ticket/products/2'}},{},resolve));
  assert.equal(stale.error,'stale');assert.equal(calls.length,0);
});
