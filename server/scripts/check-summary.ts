/** --live일 때만 OpenAI 정리+별도 검토를 호출한다. 비밀키·공급자 오류 원문은 출력하지 않는다. */
import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {loadDotEnv} from '../src/env.js';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {evaluateSummary} from './evaluate-summary.js';
import type {SummaryDiagnostics} from '../src/summary/service.js';
import vm from 'node:vm';
loadDotEnv();
const caseName=process.argv.includes('--case=sample-long')?'sample-long':process.argv.includes('--case=sample-sessions')?'sample-sessions':null;
const selectedCase=caseName?JSON.parse(readFileSync(`bench/cases/${caseName}.json`,'utf8')):null;
if(selectedCase&&process.argv.includes('--visual'))selectedCase.facts=selectedCase.facts.filter((f:any)=>!['service-sign','service-open-captions','service-closed-captions'].includes(f.id));
if(selectedCase?.raw){const sandbox:any={};vm.runInNewContext(readFileSync(new URL('../../extension/source-passages.js',import.meta.url),'utf8'),sandbox);selectedCase.quotes=Array.from(sandbox.PerformanceSourcePassages.select(selectedCase.raw),(p:any)=>p.quote);}
const cachedPath='bench/results/live-check.json',cached=existsSync(cachedPath)?JSON.parse(readFileSync(cachedPath,'utf8')).result:null;
const materials=selectedCase?.materials||cached?.materials?.map((m:any)=>({id:m.id,status:m.status}))||[{id:'sample',status:'processed'}];
const evidence=selectedCase?selectedCase.quotes.map((quote:string,i:number)=>({id:`case-${i}`,materialId:'html-case',quote,method:'html'})):cached?.evidence?.map((e:any)=>({id:e.id,materialId:e.materialId,quote:e.quote,method:e.method,box:e.box,needsReview:e.needsReview}))||[
  {id:'sample-e',materialId:'sample',method:'html',quote:'음성해설 수신기 사용 시 기기 소음이 발생할 수 있습니다. 음성해설은 11월 28일 오후 3시 회차에 제공됩니다. 사전 신청 필수이며 인원은 20명으로 제한됩니다.'}
];
console.log(JSON.stringify({stage:'preflight',keyConfigured:!!process.env.OPENAI_API_KEY,model:process.env.OPENAI_MODEL||'gpt-5.4-mini',input:selectedCase?'user-provided-excerpt':cached?'cached-ocr':'synthetic',evidenceCount:evidence.length}));
if(process.argv.includes('--live')){
  const requestId='summary-live-check',context=selectedCase?.context||{performanceId:cached?.performanceId||'nol:sample',pageUrl:'https://nol.yanolja.com/ticket/products/00009960'};
  const diagnostics:SummaryDiagnostics[]=[];
  const app=await buildApp({cfg:loadOcrConfig(),clientTokens:[],provider:{name:'not-used',recognize:async()=>{throw Error('OCR not requested');}},summaryDiagnostics:d=>diagnostics.push(d)});
  try{
    const r=await app.inject({method:'POST',url:'/v1/summary',payload:{schemaVersion:'1',requestId,context,materials,evidence}});
    const result=r.json();
    if(r.statusCode!==200){console.log(JSON.stringify({stage:'live',statusCode:r.statusCode,error:result.error}));process.exitCode=1;}
    else{
      const path=new URL('../../extension/summary-response.js',import.meta.url).href;
      const {validateSummaryResponse}=await import(path);
      validateSummaryResponse(result,requestId,context,evidence,materials);
      mkdirSync('bench/results',{recursive:true});writeFileSync('bench/results/summary-live-check.json',JSON.stringify(result,null,2));
      writeFileSync('bench/results/summary-diagnostics.json',JSON.stringify(diagnostics,null,2));
      if(selectedCase){const evaluation=evaluateSummary(result.fields,selectedCase.facts);writeFileSync('bench/results/summary-evaluation.json',JSON.stringify(evaluation,null,2));console.log(JSON.stringify({stage:'evaluation',...evaluation},null,2));if(evaluation.missing.length)process.exitCode=1;}
      console.log(JSON.stringify({stage:'live',status:result.analysisStatus,extensionValidation:'passed',fields:result.fields.map((f:any)=>({category:f.category,summary:f.summary,evidenceIds:f.evidenceIds})),rejectedCount:result.rejectedCount,timings:result.timings},null,2));
    }
  }finally{await app.close();}
}
