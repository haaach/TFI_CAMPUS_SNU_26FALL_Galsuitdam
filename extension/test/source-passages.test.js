import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sandbox={};vm.runInNewContext(readFileSync(new URL('../source-passages.js',import.meta.url),'utf8'),sandbox);
const {select,span,heading}=sandbox.PerformanceSourcePassages;
const fixture=JSON.parse(readFileSync(new URL('../../server/bench/cases/sample-long.json',import.meta.url),'utf8'));
test('하나로 합쳐진 긴 안내에서 접근성 문단만 추리고 정확한 원문 부분 문자열을 보존한다',()=>{
  const parts=select(fixture.raw),text=parts.map(p=>p.quote).join('\n');
  for(const term of ['휠체어석 위치','별빛극단 콜센터','5월 7일','우선예매','기기 소음','화장실은 건물 3층','엘리베이터 이용'])assert.ok(text.includes(term),term);
  for(const term of ['16세 이상','할인 적용','포그','유혈','핀 마이크','주차 공간','물품보관소'])assert.ok(!text.includes(term),term);
  assert.ok(text.length<fixture.raw.length*.75);
  for(const p of parts)assert.equal(p.quote,fixture.raw.slice(p.start,p.end));
});
test('선택된 문단의 문자 위치를 원래 텍스트 노드의 Range로 연결한다',()=>{
  const text='일반 안내. ■ 접근성 회차 안내 - 음성해설을 제공합니다.■ 할인 안내 - 증빙 필요';
  const nodes=[{textContent:text.slice(0,25)},{textContent:text.slice(25)}],part=select(text)[0],range=span(nodes,text,part);
  const restored=range.startNode===range.endNode?range.startNode.textContent.slice(range.startOffset,range.endOffset):range.startNode.textContent.slice(range.startOffset)+range.endNode.textContent.slice(0,range.endOffset);
  assert.equal(restored,part.quote);assert.ok(!restored.includes('증빙'));
  assert.equal(span([{textContent:'바뀐 원문'}],text,part),null);
});
test('별도 문단인 신청 조건은 접근성 제목 문맥에서 보존하고 다음 섹션에서는 해제한다',()=>{
  const current=heading('■ 접근성 회차 안내');
  assert.equal(select('- 신청은 홈페이지에서 진행합니다.',current).length,1);
  assert.equal(select('- 개인 아이디로 예매해 주세요.',heading('■ 할인 안내',current)).length,0);
  assert.equal(select('0000-1111').length,1);
});
