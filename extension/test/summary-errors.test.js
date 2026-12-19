import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summaryError,summaryFailureMessage} from '../summary-errors.js';
import {buildCards} from '../summary.js';
test('같은 429라도 OpenAI 요청 제한·잔액 부족·로컬 요청 제한을 구분한다',()=>{
  assert.match(summaryError('public_daily_limit',429),/오늘의 분석 요청 한도/);
  assert.match(summaryError('summary_rate_limited',502),/OpenAI 요청 한도/);
  assert.match(summaryError('summary_quota_exceeded',502),/잔액/);
  assert.match(summaryError('unknown',429),/로컬 서버의 요청 한도/);
});
test('서버 구버전·호출 인증·네트워크·시간 초과를 구분한다',()=>{
  assert.match(summaryError('summary_review_invalid',502),/응답 형식/);
  assert.match(summaryError('summary_review_incomplete',502),/항목 ID/);
  assert.match(summaryError('unknown',404),/서버에 요약 기능이 없습니다/);
  assert.match(summaryError('unauthorized',401),/로컬 서버 호출 인증/);
  assert.match(summaryFailureMessage(new TypeError('Failed to fetch')),/분석 서버에 연결하지 못했습니다/);
  assert.match(summaryFailureMessage({name:'TimeoutError'}),/시간이 초과/);
});
test('실패 원인을 각 카드에서 직접 읽을 수 있고 원문은 계속 보존한다',()=>{
  const e={id:'e',materialId:'h',quote:'음성해설 안내'},reason=summaryError('summary_rate_limited',502);
  const cards=buildCards([e],[{id:'h',status:'processed'}],null,'fallback',reason);
  assert.ok(cards.every(c=>c.limitation.includes(reason)&&c.status==='unknown'));
  assert.equal(cards[2].items[0],e);
});
