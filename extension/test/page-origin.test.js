import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../page-origin.js',import.meta.url),'utf8');
test('패널 열기 전 링크 초점과 스크롤을 복구하고 다른 주소에는 적용하지 않는다',async()=>{
  for(const navigate of [false,true]){
    let handler,focused=0,scrolled;
    const link={isConnected:true,focus(){focused++;document.activeElement=this;}},document={activeElement:link,body:{},documentElement:{},addEventListener(){},hasFocus:()=>true};
    const location={href:'https://nol.yanolja.com/ticket/products/1'},window={scrollX:0,scrollY:420,getSelection:()=>null,addEventListener(){},focus(){},scrollTo:r=>scrolled=r};
    const c={document,window,location,chrome:{runtime:{id:'x',onMessage:{addListener:fn=>handler=fn}}}};
    vm.runInNewContext(code,c);handler({type:'SAVE_ORIGIN'},{id:'x'},()=>{});document.activeElement={};
    if(navigate)location.href='https://nol.yanolja.com/ticket/products/2';
    const r=await new Promise(resolve=>handler({type:'RESTORE_ORIGIN'},{id:'x'},resolve));
    assert.equal(focused,navigate?0:1);assert.equal(r.ok,!navigate);if(!navigate)assert.equal(scrolled.top,420);
  }
});
test('같은 단축키의 action 동작으로 열고 닫으며 닫은 뒤 원래 위치 복귀를 요청한다',async()=>{
  let click;const calls=[],event={addListener(){}};
  const chrome={action:{onClicked:{addListener:fn=>click=fn},setTitle:async()=>{}},runtime:{onConnect:event,onMessage:event},sidePanel:{open:async()=>calls.push('open'),close:async()=>calls.push('close'),onClosed:event},tabs:{onActivated:event,onUpdated:event,query:async()=>[{id:4}],sendMessage:async(id,m)=>{calls.push(m.type);return {ok:true};}}};
  vm.runInNewContext(readFileSync(new URL('../worker.js',import.meta.url),'utf8'),{chrome});
  click({id:4,windowId:2});assert.deepEqual(calls,['SAVE_ORIGIN','open']);
  await new Promise(resolve=>setImmediate(resolve));click({id:4,windowId:2});
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(calls,['SAVE_ORIGIN','open','close','CLEANUP','RESTORE_ORIGIN']);
});

test('다른 공연을 새로고침한 후 닫으면 옛 탭이 아니라 갱신한 탭을 정리·복원한다',async()=>{
  let click,connect,message;const calls=[],event={addListener(){}};
  const chrome={action:{onClicked:{addListener:fn=>click=fn},setTitle:async()=>{}},runtime:{onConnect:{addListener:fn=>connect=fn},onMessage:event},sidePanel:{open:async()=>{},close:async()=>{},onClosed:event},tabs:{onActivated:event,onUpdated:event,query:async()=>[{id:9}],sendMessage:async(id,m)=>{calls.push([id,m.type]);return {ok:true};}}};
  vm.runInNewContext(readFileSync(new URL('../worker.js',import.meta.url),'utf8'),{chrome});
  click({id:4,windowId:2});await new Promise(resolve=>setImmediate(resolve));
  connect({name:'panel',onMessage:{addListener:fn=>message=fn},onDisconnect:event});message({tabId:9,windowId:2});
  click({id:9,windowId:2});await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.slice(-2),[[9,'CLEANUP'],[9,'RESTORE_ORIGIN']]);
});
