import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPanelConnection} from '../panel-connection.js';
import {watchPage} from '../page-watch.js';
const event=()=>{const listeners=new Set();return {addListener(fn){listeners.add(fn);},removeListener(fn){listeners.delete(fn);},emit(...args){for(const fn of [...listeners])fn(...args);}};};
const tick=()=>new Promise(resolve=>setTimeout(resolve,15));
test('끊어진 포트를 재사용하지 않고 새 연결에 현재 탭을 바인딩한다',()=>{
  const ports=[],messages=[];const runtime={connect(){const p={onMessage:event(),onDisconnect:event(),dead:false,disconnect(){this.dead=true;},postMessage(value){if(this.dead)throw Error('Attempting to use a disconnected port object');messages.push(value);}};ports.push(p);return p;}};
  const c=createPanelConnection(runtime,()=>{});assert.equal(c.bind({tabId:1}),true);
  ports[0].dead=true;ports[0].onDisconnect.emit();assert.equal(c.bind({tabId:2}),true);assert.equal(ports.length,2);assert.deepEqual(messages,[{tabId:1},{tabId:2}]);
  // onDisconnect보다 먼저 postMessage가 실패하는 경합도 처리한다.
  ports[1].dead=true;assert.equal(c.bind({tabId:3}),true);assert.equal(ports.length,3);c.close();assert.equal(c.bind({tabId:4}),false);
});
test('연결 생성 자체가 실패해도 호출자에게 원시 포트 오류를 던지지 않는다',()=>{
  const c=createPanelConnection({connect(){throw Error('disconnected');}},()=>{});assert.equal(c.bind({tabId:1}),false);
});
test('같은 탭 이동·새 공연 탭·미지원 페이지를 자동 구분하고 완료마다 한 번만 시작한다',async()=>{
  let tab={id:1,windowId:7,url:'https://nol.yanolja.com/ticket/products/1',status:'complete'};
  const starts=[],resets=[],unsupported=[],tabs={query:async()=>[tab],onActivated:event(),onUpdated:event()};
  const watcher=watchPage(tabs,{delay:0,onReset:t=>resets.push(t?.id),onStart:t=>starts.push(t.url),onUnsupported:t=>unsupported.push(t?.id)});
  await tick();assert.equal(starts.length,1);
  tab={...tab,url:'https://nol.yanolja.com/ticket/products/2',status:'loading'};tabs.onUpdated.emit(1,{status:'loading',url:tab.url});await tick();assert.equal(starts.length,1);assert.equal(resets.length,2);
  tab.status='complete';tabs.onUpdated.emit(1,{status:'complete'});await tick();tabs.onUpdated.emit(1,{status:'complete'});await tick();assert.equal(starts.length,2);
  tab={...tab,id:9,url:'https://tickets.interpark.com/goods/3'};tabs.onActivated.emit({tabId:9,windowId:7});await tick();assert.equal(starts.length,3);
  tab={...tab,url:'https://nol.yanolja.com/ticket'};tabs.onUpdated.emit(9,{url:tab.url,status:'complete'});await tick();assert.equal(starts.length,3);assert.equal(unsupported.length,1);
  tabs.onActivated.emit({tabId:88,windowId:8});await tick();assert.equal(resets.length,4);
  watcher.dispose();tab={...tab,url:'https://tickets.interpark.com/goods/4'};tabs.onUpdated.emit(9,{url:tab.url});await tick();assert.equal(starts.length,3);
});
test('같은 URL 재로딩과 빠른 페이지 이동 뒤에도 오래된 분석 시작을 실행하지 않는다',async()=>{
  let tab={id:1,windowId:7,url:'https://nol.yanolja.com/ticket/products/1',status:'complete'};
  const starts=[],tabs={query:async()=>[tab],onActivated:event(),onUpdated:event()};
  const watcher=watchPage(tabs,{delay:0,onReset(){},onUnsupported(){},onStart:t=>starts.push(t.url)});await tick();
  tab={...tab,status:'loading'};tabs.onUpdated.emit(1,{status:'loading'});await tick();tab={...tab,status:'complete'};tabs.onUpdated.emit(1,{status:'complete'});await tick();assert.equal(starts.length,2);
  tab={...tab,url:'https://nol.yanolja.com/ticket/products/2'};tabs.onUpdated.emit(1,{url:tab.url});tab={...tab,url:'https://nol.yanolja.com/ticket/products/3'};tabs.onUpdated.emit(1,{url:tab.url});await tick();
  assert.equal(starts.length,3);assert.ok(starts[2].endsWith('/3'));watcher.dispose();
});
