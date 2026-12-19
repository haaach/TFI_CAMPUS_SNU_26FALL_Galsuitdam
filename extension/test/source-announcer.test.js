import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSourceAnnouncer} from '../source-announcer.js';

function setup(){
  const element={textContent:''},tasks=[];
  const announcer=createSourceAnnouncer(element,{schedule(fn){tasks.push(fn);return tasks.length;},cancel(){}});
  return {element,tasks,announcer};
}
test('강조된 원문을 그대로 전달하고 같은 문구도 다시 알릴 수 있다',()=>{
  const {element,tasks,announcer}=setup(),quote='별빛극단\n0000-1111 <안내>';
  announcer.read(quote);assert.equal(element.textContent,'');tasks[0]();assert.equal(element.textContent,quote);
  announcer.read(quote);assert.equal(element.textContent,'');tasks[1]();assert.equal(element.textContent,quote);
});
test('페이지 변경·다른 항목 선택 후에는 이전 원문을 늦게 알리지 않는다',()=>{
  const {element,tasks,announcer}=setup();announcer.read('이전 원문');announcer.clear();tasks[0]();assert.equal(element.textContent,'');
  announcer.read('첫 번째 원문');announcer.read('두 번째 원문');tasks[1]();assert.equal(element.textContent,'');tasks[2]();assert.equal(element.textContent,'두 번째 원문');
});
test('빈 원문은 읽기 알림으로 만들지 않는다',()=>{
  const {tasks,announcer}=setup();announcer.read('  ');assert.equal(tasks.length,0);
});
test('낭독용 원문에서 선두 도형만 제외하며 원본과 숫자·부정은 보존한다',()=>{
 const {element,tasks,announcer}=setup(),quote='■ 안내\n  ● 제공하지 않습니다. 0000-1111';announcer.read(quote);tasks[0]();assert.equal(element.textContent,'안내\n제공하지 않습니다. 0000-1111');assert.equal(quote,'■ 안내\n  ● 제공하지 않습니다. 0000-1111');
});
