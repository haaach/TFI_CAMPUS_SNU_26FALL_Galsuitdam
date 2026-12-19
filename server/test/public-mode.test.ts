import {it,expect} from 'vitest';
import {loadPublicMode,validPublicInput} from '../src/public-mode.js';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {FakeOcrProvider} from './fakeProvider.js';
import Fastify from 'fastify';
import {registerOcrRoutes} from '../src/ocr/route.js';
import type {OcrService} from '../src/ocr/service.js';

const context={pageUrl:'https://nol.yanolja.com/ticket/products/00016069',performanceId:'nol:00016069'};
it('공개 모드는 명시적 설정과 두 요청 한도가 모두 필요하다',()=>{
 expect(loadPublicMode({})).toBeUndefined();
 expect(()=>loadPublicMode({PUBLIC_API_MODE:'true'})).toThrow();
 expect(()=>loadPublicMode({PUBLIC_API_MODE:'true',PUBLIC_API_ACKNOWLEDGE_UNAUTHENTICATED:'true',PUBLIC_OCR_DAILY_LIMIT:'0',PUBLIC_SUMMARY_DAILY_LIMIT:'1'})).toThrow();
 expect(loadPublicMode({PUBLIC_API_MODE:'true',PUBLIC_API_ACKNOWLEDGE_UNAUTHENTICATED:'true',PUBLIC_OCR_DAILY_LIMIT:'3',PUBLIC_SUMMARY_DAILY_LIMIT:'5'})).toEqual({ocrDailyLimit:3,summaryDailyLimit:5});
});
it('공개 요청은 NOL 공연 주소와 일치하는 ID만 받으며 강제 재분석과 이미지 업로드를 거부한다',()=>{
 expect(validPublicInput({context,images:[{src:'x'}]},'/v1/ocr')).toBe(true);
 for(const c of [{...context,pageUrl:'https://nol.yanolja.com.evil.test/ticket/products/00016069'},{...context,performanceId:'nol:1'},{...context,pageUrl:'http://nol.yanolja.com/ticket/products/00016069'}])expect(validPublicInput({context:c},'/v1/summary')).toBe(false);
 expect(validPublicInput({context,forceRefresh:true},'/v1/summary')).toBe(false);
 expect(validPublicInput({context,images:[{dataBase64:'abc'}]},'/v1/ocr')).toBe(false);
 expect(validPublicInput({context,images:[null]},'/v1/ocr')).toBe(false);
});
it('공개 API 한도는 요청자의 주소와 관계없이 적용하며 healthz는 유지한다',async()=>{
 const app=await buildApp({cfg:loadOcrConfig({}),provider:new FakeOcrProvider(),clientTokens:[],publicMode:{ocrDailyLimit:1,summaryDailyLimit:1},quota:{consume:()=>true,close:()=>{}}});
 try{
  const post=()=>app.inject({method:'POST',url:'/v1/summary',payload:{context}});
  expect((await post()).statusCode).toBe(400);
  const second=await post();expect(second.statusCode).toBe(429);expect(second.json().error).toBe('public_daily_limit');
  expect((await app.inject({method:'GET',url:'/healthz'})).statusCode).toBe(200);
 }finally{await app.close();}
});
it('영구 한도가 소진되면 OpenAI 공급자를 호출하지 않는다',async()=>{
 let calls=0;const app=await buildApp({cfg:loadOcrConfig({}),provider:new FakeOcrProvider(),clientTokens:[],publicMode:{ocrDailyLimit:2,summaryDailyLimit:2},quota:{consume:()=>false,close:()=>{}},summaryProvider:{generate:async()=>{calls++;return {fields:[]};}}});
 try{
  const response=await app.inject({method:'POST',url:'/v1/summary',payload:{schemaVersion:'1',requestId:'x',context,materials:[{id:'h',status:'processed'}],evidence:[{id:'e',materialId:'h',method:'html',quote:'안내보행 지원'}]}});
  expect(response.statusCode).toBe(502);expect(response.json().error).toBe('summary_rate_limited');expect(calls).toBe(0);
 }finally{await app.close();}
});
it('OCR 요청이 한도를 넘으면 추가 처리를 시작하지 않고 기존 요청 종료 후 다시 받는다',async()=>{
 const app=Fastify();let release!:()=>void,started!:()=>void;const gate=new Promise<void>(r=>release=r),entered=new Promise<void>(r=>started=r);let calls=0;
 await registerOcrRoutes(app,{run:async()=>{calls++;started();await gate;return {ok:true};}} as unknown as OcrService,loadOcrConfig({}),1);
 const payload={schemaVersion:'1',requestId:'x',context,images:[{materialId:'i',src:'https://ticketimage.interpark.com/example.jpg'}]};
 try{
  const first=Promise.resolve(app.inject({method:'POST',url:'/v1/ocr',payload}));await entered;
  const rejected=await app.inject({method:'POST',url:'/v1/ocr',payload});expect(rejected.statusCode).toBe(429);expect(calls).toBe(1);
  release();expect((await first).statusCode).toBe(200);expect((await app.inject({method:'POST',url:'/v1/ocr',payload})).statusCode).toBe(200);expect(calls).toBe(2);
 }finally{release();await app.close();}
});
