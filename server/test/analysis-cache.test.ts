import {it,expect} from 'vitest';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import sharp from 'sharp';
import {LocalCache} from '../src/cache.js';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {FakeOcrProvider} from './fakeProvider.js';
import type {JsonProvider} from '../src/summary/openai.js';
import type {SummaryInput,SummaryField} from '../src/summary/contract.js';
import {canonicalSummary} from '../src/summary/cache.js';
import {coverageRequirements,missingCoverage} from '../src/summary/coverage.js';
const input=(quote='점자 자료 제공'):SummaryInput=>({schemaVersion:'1',requestId:'first',context:{performanceId:'nol:1',pageUrl:'https://nol.yanolja.com/ticket/products/1'},materials:[{id:'html',status:'processed'}],evidence:[{id:'source',materialId:'html',method:'html',quote}]});
function provider(identity='model-a'){
  let calls=0,uncertain=false,rejectedIndex:number|null=null;
  const service:JsonProvider={cacheIdentity:identity,generate:async(_,value)=>{
    calls++;const data=value as any;
    if(data.candidates)return {checks:Object.fromEntries(data.candidates.map((c:any,index:number)=>[c.candidateId,uncertain&&(rejectedIndex===null||index===rejectedIndex)?'uncertain':'supported']))};
    return {fields:data.evidence.map((e:any)=>({category:'sessions',topic:'braille',service:'braille',session:null,field:'support',summary:e.quote,limitation:null,status:'found',citations:[{evidenceId:e.id,quote:e.quote}]}))};
  }};
  return {service,get calls(){return calls;},reject(index?:number){uncertain=true;rejectedIndex=index??null;}};
}
async function directoryTest(run:(directory:string)=>Promise<void>){
  const root=resolve('.runtime/cache-tests');await mkdir(root,{recursive:true});const directory=await mkdtemp(join(root,'case-'));
  try{await run(directory);}finally{if(!resolve(directory).startsWith(root+sep))throw Error('invalid test cleanup');await rm(directory,{recursive:true,force:true});}
}
const appFor=(p:JsonProvider,options={})=>buildApp({cfg:loadOcrConfig({}),provider:new FakeOcrProvider(),summaryProvider:p,clientTokens:[],...options});
const post=(app:Awaited<ReturnType<typeof buildApp>>,payload:SummaryInput)=>app.inject({method:'POST',url:'/v1/summary',payload});

it('시간 제한으로 끝난 부분 결과에는 짧은 캐시 만료를 적용할 수 있다',async()=>{
 let time=0;const cache=new LocalCache('test',value=>typeof value==='string'?value:undefined,{ttlMs:1000,now:()=>time});
 const key='a'.repeat(64);await cache.set(key,'partial',50);time=49;expect(await cache.get(key)).toBe('partial');time=50;expect(await cache.get(key)).toBeUndefined();
});

it('서버 재시작 후에도 원문이 같으면 재검토 없이 복원하며 현재 근거 ID로 연결한다',async()=>directoryTest(async directory=>{
 const p=provider();let app=await appFor(p.service,{analysisCache:{directory}});
 const first=(await post(app,input())).json();expect(first.fields).toHaveLength(1);expect(p.calls).toBe(2);await app.close();
 const unused=provider();app=await appFor(unused.service,{analysisCache:{directory}});
 try{
  const request=input();request.requestId='current';request.context.pageUrl+='?tracking=changed#details';request.materials[0]!.id='new-material';request.evidence[0]!.id='new-evidence';request.evidence[0]!.materialId='new-material';
  const response=(await post(app,request)).json();expect(unused.calls).toBe(0);expect(response).toMatchObject({cacheHit:true,requestId:'current',checkedMaterialIds:['new-material']});
  expect(response.fields[0]).toMatchObject({summary:first.fields[0].summary,evidenceIds:['new-evidence'],citations:[{evidenceId:'new-evidence',quote:'점자 자료 제공'}]});
  const files=await readdir(join(directory,'summary'));const saved=await readFile(join(directory,'summary',files[0]!),'utf8');
  expect(saved).not.toContain('tracking=changed');expect(saved).not.toContain('new-evidence');
 }finally{await app.close();}
}));
it('원문·검사 표시·자료 처리 상태·수집 완료 여부·공연·모델이 다르면 재사용하지 않는다',()=>{
 const original=input(),key=(value:SummaryInput,model='model-a')=>canonicalSummary(value).key(model),expected=key(original);
 for(const change of [
  (i:SummaryInput)=>{i.evidence[0]!.quote+=' · 문의 필요';},(i:SummaryInput)=>{i.evidence[0]!.needsReview=true;},
  (i:SummaryInput)=>{i.materials.push({id:'failed',status:'failed'});},(i:SummaryInput)=>{i.collectionComplete=false;},
  (i:SummaryInput)=>{i.context.performanceId='nol:2';},
 ]){const changed=structuredClone(original);change(changed);expect(key(changed)).not.toBe(expected);}
 expect(key(original,'model-b')).not.toBe(expected);
 expect(key({...original,forceRefresh:false,collectionComplete:true})).toBe(expected);
 const location=structuredClone(original);location.evidence[0]!.box={x:1,y:2,width:3,height:4};expect(key(location)).toBe(expected);
 location.evidence[0]!.method='ocr';const positioned=canonicalSummary(location);expect(positioned.canonical.evidence[0]!.box).toEqual(location.evidence[0]!.box);
 const moved=structuredClone(location);moved.evidence[0]!.box!.y=100;expect(key(moved)).not.toBe(key(location));
});
it('일반 새로고침은 재사용하고 명시적 새로 분석은 생성·검토를 다시 한다',async()=>{
 const p=provider(),app=await appFor(p.service);
 try{
  expect((await post(app,input())).json().cacheHit).toBe(false);expect((await post(app,input())).json().cacheHit).toBe(true);expect(p.calls).toBe(2);
  expect((await post(app,{...input(),forceRefresh:true})).json().cacheHit).toBe(false);expect(p.calls).toBe(4);
  expect((await post(app,input())).json().cacheHit).toBe(true);
 }finally{await app.close();}
});
it('재분석에서 나온 일부 결과는 같은 원문의 기존 완전한 결과를 덮어쓰지 않는다',async()=>{
 const p=provider(),app=await appFor(p.service);
 const request=input();request.evidence.push({id:'other',materialId:'html',method:'html',quote:'점자 안내 책자 제공'});
 try{const complete=(await post(app,request)).json();expect(complete.fields).toHaveLength(2);p.reject(1);const partial=(await post(app,{...request,forceRefresh:true})).json();expect(partial.analysisStatus).toBe('partial');expect(partial.fields).toHaveLength(1);
  const restored=(await post(app,request)).json();expect(restored.cacheHit).toBe(true);expect(restored.fields).toEqual(complete.fields);expect(restored.analysisStatus).toBe('complete');
 }finally{await app.close();}
});
it('일부 자료 실패·미완료 수집은 완전 분석으로 표시하거나 완전 입력과 섞지 않는다',async()=>{
 const p=provider(),app=await appFor(p.service);
 try{
  for(const request of [{...input(),collectionComplete:false},{...input(),materials:[...input().materials,{id:'image',status:'failed' as const}]}])expect((await post(app,request)).json().analysisStatus).toBe('partial');
  expect((await post(app,input())).json()).toMatchObject({analysisStatus:'complete',cacheHit:false});
 }finally{await app.close();}
});
it('동일 입력의 동시 요청은 한 작업을 공유하고 요청 ID는 각각 유지한다',async()=>{
 const p=provider();let release!:()=>void,entered!:()=>void;const started=new Promise<void>(resolve=>entered=resolve),gate=new Promise<void>(resolve=>release=resolve);
 const service:JsonProvider={generate:async(...args)=>{entered();await gate;return p.service.generate(...args);}};
 const app=await appFor(service);
 try{
  const first=Promise.resolve(post(app,input()));await started;const second=Promise.resolve(post(app,{...input(),requestId:'second'}));
  await new Promise(resolve=>setTimeout(resolve,20));release();const [a,b]=await Promise.all([first,second]);
  expect(a.statusCode).toBe(200);expect(b.statusCode).toBe(200);expect(a.json().requestId).toBe('first');expect(b.json().requestId).toBe('second');expect(p.calls).toBe(2);
 }finally{release();await app.close();}
});
it('만료된 저장 결과와 손상된 JSON은 실패 없이 다시 분석한다',async()=>directoryTest(async directory=>{
 let time=0;const p=provider();let app=await appFor(p.service,{analysisCache:{directory,ttlMs:100,now:()=>time}});
 await post(app,input());await app.close();time=200;
 app=await appFor(p.service,{analysisCache:{directory,ttlMs:100,now:()=>time}});await post(app,input());expect(p.calls).toBe(4);await app.close();
 const file=(await readdir(join(directory,'summary')))[0]!;await writeFile(join(directory,'summary',file),'{broken');
 app=await appFor(p.service,{analysisCache:{directory,now:()=>time}});try{expect((await post(app,input())).statusCode).toBe(200);expect(p.calls).toBe(6);}finally{await app.close();}
}));
it('저장 파일의 인용을 변조해도 확인된 결과로 재사용하지 않는다',async()=>directoryTest(async directory=>{
 const p=provider();let app=await appFor(p.service,{analysisCache:{directory}});await post(app,input());await app.close();
 const file=join(directory,'summary',(await readdir(join(directory,'summary')))[0]!);const data=JSON.parse(await readFile(file,'utf8'));data.value.fields[0].citations[0].quote='없는 인용';await writeFile(file,JSON.stringify(data));
 app=await appFor(p.service,{analysisCache:{directory}});try{expect((await post(app,input())).json().cacheHit).toBe(false);expect(p.calls).toBe(4);}finally{await app.close();}
}));
it('저장 용량 제한과 쓰기 실패는 메모리 재사용·분석을 중단하지 않는다',async()=>directoryTest(async directory=>{
 const decode=(value:unknown)=>typeof value==='string'?value:undefined;const cache=new LocalCache('test',decode,{directory,maxEntries:2});
 const keys=['a','b','c'].map(s=>s.repeat(64));for(const key of keys)await cache.set(key,key);
 expect((await readdir(join(directory,'test'))).length).toBe(2);expect(await cache.get(keys[2]!)).toBe(keys[2]);
 const blocked=join(directory,'file');await writeFile(blocked,'file');const fallback=new LocalCache('test',decode,{directory:blocked});await fallback.set(keys[0]!,'usable');expect(await fallback.get(keys[0]!)).toBe('usable');
}));
it('OCR은 이미지 바이트로 재사용하고 새 문서의 토큰·자료 ID·URL로 응답을 조립한다',async()=>directoryTest(async directory=>{
 const image=await sharp({create:{width:300,height:300,channels:3,background:'#fff'}}).png().toBuffer();
 const makeProvider=()=>new FakeOcrProvider(()=>[{text:'점자',x:10,y:10,width:80,height:20,confidence:.99}]);let p=makeProvider();
 const payload=(dataBase64:string,locatorToken='old')=>({schemaVersion:'1',requestId:'ocr',context:input().context,images:[{materialId:'image-'+locatorToken,src:'https://ticketimage.interpark.com/'+locatorToken+'.png',dataBase64,locatorToken,naturalWidth:300,naturalHeight:300}]});
 let app=await buildApp({cfg:loadOcrConfig({}),provider:p,clientTokens:[],analysisCache:{directory}});
 expect((await app.inject({method:'POST',url:'/v1/ocr',payload:payload(image.toString('base64'))})).statusCode).toBe(200);expect(p.calls).toBe(1);await app.close();
 p=makeProvider();app=await buildApp({cfg:loadOcrConfig({}),provider:p,clientTokens:[],analysisCache:{directory}});
 try{
  const result=(await app.inject({method:'POST',url:'/v1/ocr',payload:payload(image.toString('base64'),'current')})).json();expect(p.calls).toBe(0);expect(result.evidence[0]).toMatchObject({materialId:'image-current',locator:{token:'current',src:'https://ticketimage.interpark.com/current.png'}});
  await app.inject({method:'POST',url:'/v1/ocr',payload:{...payload(image.toString('base64')),forceRefresh:true}});expect(p.calls).toBe(1);
  const changed=await sharp({create:{width:300,height:300,channels:3,background:'#000'}}).png().toBuffer();await app.inject({method:'POST',url:'/v1/ocr',payload:payload(changed.toString('base64'))});expect(p.calls).toBe(2);
 }finally{await app.close();}
}));
it('회차의 일부 날짜·시간이나 문의 전화가 빠지면 누락으로 남긴다',()=>{
 const source=input('접근성 회차: 11월 7일 15시, 11월 8일 19시 30분');
 const schedule:SummaryField={category:'sessions',service:null,field:'schedule',summary:'접근성 회차 11월 7일 15시',session:null,limitation:null,status:'found',citations:[{evidenceId:'source',quote:source.evidence[0]!.quote}]};
 expect(missingCoverage(coverageRequirements(source),[schedule]).some(r=>r.topic==='schedule')).toBe(true);
 expect(missingCoverage(coverageRequirements(source),[{...schedule,summary:source.evidence[0]!.quote}])).toEqual([]);
 expect(missingCoverage(coverageRequirements(source),[{...schedule,summary:'접근성 회차 11월 7일 19시 30분, 11월 8일 15시'}]).some(r=>r.topic==='schedule')).toBe(true);
 expect(missingCoverage(coverageRequirements(source),[{...schedule,summary:'접근성 회차 11.07. 15:00, 11.08. 19:30'}])).toEqual([]);
 const contact=input('문의 전화 0000-1111'),field:SummaryField={...schedule,category:'contact',field:'contact',summary:'공연장에 문의',citations:[{evidenceId:'source',quote:contact.evidence[0]!.quote}]};
 expect(missingCoverage(coverageRequirements(contact),[field]).some(r=>r.topic==='contact')).toBe(true);
 expect(missingCoverage(coverageRequirements(contact),[{...field,summary:'문의 전화 0000-1111'}])).toEqual([]);
});
