import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preferenceOptions,normalizeSelection,readPreferences,writePreferences,preferredCards} from '../preferences.js';
test('21개 항목은 고유하며 기존 아이콘 두 개와 픽토그램 19개를 제공한다',()=>{
 assert.equal(preferenceOptions.length,21);assert.equal(new Set(preferenceOptions.map(o=>o.id)).size,21);
 assert.equal(preferenceOptions.filter(o=>o.pictogram).length,19);
});
test('선택 순서를 저장·복원하고 알 수 없는 항목과 중복을 제거한다',()=>{
 const values=new Map(),storage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)};
 assert.equal(readPreferences(storage),null);assert.equal(writePreferences(storage,['touch_tour','braille','touch_tour','bad']),true);
 assert.deepEqual(readPreferences(storage),['touch_tour','braille']);assert.deepEqual(normalizeSelection(['bad',3]),[]);
 assert.equal(writePreferences(storage,[]),true);assert.deepEqual(readPreferences(storage),[]);
});
test('손상된 설정·저장 차단으로 패널이 중단되지 않는다',()=>{
 assert.equal(readPreferences({getItem:()=>'{broken'}),null);
 assert.equal(readPreferences({getItem:()=>'{"version":2,"topics":[]}'}),null);
 assert.equal(writePreferences({setItem(){throw Error('blocked');}},['braille']),false);
});
test('확인된 선택 항목만 선택 순서대로 보여주며 비선택·미확인은 숨긴다',()=>{
 const cards=[{id:'braille',summaryItems:[{summary:'점자 제공'}]},{id:'touch_tour',summaryItems:[{summary:'터치투어 제공'}]},{id:'large_print',summaryItems:[]}];
 assert.deepEqual(preferredCards(cards,['touch_tour','large_print','braille']).map(c=>c.id),['touch_tour','braille']);
 assert.deepEqual(preferredCards(cards,[]),[]);
});
test('강한 빛 선택이 소음만 있는 감각 주의사항을 노출하지 않는다',()=>{
 const cards=[{id:'sensory_warning',summaryItems:[{summary:'기기 소음 발생 가능'},{summary:'강한 빛 사용'}]}];
 const result=preferredCards(cards,['light_warning']);assert.equal(result[0].summaryItems.length,1);assert.equal(result[0].summaryItems[0].summary,'강한 빛 사용');
});
