import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageReadoutText,isImageSource} from '../image-readout.js';
import {createSourceAnnouncer} from '../source-announcer.js';

const ocr=(quote,extra={})=>({id:quote,materialId:'image-0',method:'ocr',quote,...extra});

test('반복 접두사 없이 이미지 원문의 모든 줄을 순서대로 읽는다',()=>{
  assert.equal(imageReadoutText([ocr('음성해설 회차'),ocr('11월 28일(금) 오후 3시')]),'음성해설 회차\n11월 28일(금) 오후 3시');
});

test('선두 도형 기호는 빼고 숫자·전화번호·부정 표현은 그대로 둔다',()=>{
  assert.equal(imageReadoutText([ocr('■ 문의: 0000-1111'),ocr('● 터치투어는 제공하지 않습니다.')]),'문의: 0000-1111\n터치투어는 제공하지 않습니다.');
});

test('확인이 필요한 줄이 있으면 끝에 한 번만 알린다',()=>{
  const text=imageReadoutText([ocr('신청 마감 11월 25일',{needsReview:true}),ocr('오후 6시까지',{needsReview:true})]);
  assert.match(text,/확인이 필요합니다\.$/);
  assert.equal(text.match(/확인이 필요합니다/g).length,1);
});

test('HTML 근거나 빈 줄은 이미지 읽기에 섞지 않는다',()=>{
  assert.equal(imageReadoutText([{method:'html',quote:'상세 글'},ocr('  ')]),'');
  assert.equal(imageReadoutText([]),'');
  assert.equal(isImageSource({method:'html'}),false);
  assert.equal(isImageSource(ocr('a')),true);
});

test('읽기 문구는 기존 상태 알림 영역으로 전달되고 다른 선택이 이어지면 이전 문구를 늦게 읽지 않는다',()=>{
  const element={textContent:''},tasks=[];
  const announcer=createSourceAnnouncer(element,{schedule(fn){tasks.push(fn);return tasks.length;},cancel(){}});
  announcer.read(imageReadoutText([ocr('첫 이미지 글')]));
  announcer.read(imageReadoutText([ocr('두 번째 이미지 글')]));
  tasks[0]();assert.equal(element.textContent,'');
  tasks[1]();assert.equal(element.textContent,'두 번째 이미지 글');
});
