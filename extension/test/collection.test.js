import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectStablePage} from '../collection.js';
const page=(quote='원문',token='old')=>({title:'공연',materials:[{id:'h',status:'processed'}],evidence:[{id:'e',materialId:'h',method:'html',quote,locator:{token}}],images:[],collectionComplete:true});
test('늦게 로드된 문구가 안정될 때까지 기다리고 마지막 위치 토큰을 반환한다',async()=>{
 let calls=0;const result=await collectStablePage(async()=>page(++calls<3?'앞부분':'전체',String(calls)),{sleep:async()=>{}});
 assert.equal(calls,5);assert.equal(result.evidence[0].quote,'전체');assert.equal(result.evidence[0].locator.token,'5');
});
test('미로딩과 계속 바뀌는 페이지는 완전히 수집했다고 주장하지 않는다',async()=>{
 let calls=0;const result=await collectStablePage(async()=>page(String(calls++)),{attempts:4,sleep:async()=>{}});
 assert.equal(result.collectionComplete,false);assert.equal(calls,4);
 const loading=await collectStablePage(async()=>({...page(),materials:[{id:'i',status:'not_loaded'}]}),{attempts:3,sleep:async()=>{}});assert.equal(loading.collectionComplete,false);
});
test('공연이 바뀌면 후속 수집과 이전 결과 적용을 중단한다',async()=>{
 let calls=0;assert.equal(await collectStablePage(async()=>{calls++;return page();},{current:()=>false}),null);assert.equal(calls,1);
});
