/** 실제 이미지 1장의 다운로드·전처리·CLOVA·확장 응답 검증을 점검한다.
 * 기본은 사전 점검만 수행. --live를 명시해야 유료 OCR을 호출한다.
 * 결과는 git 제외된 bench/results에 보관하며 비밀 설정은 출력하지 않는다.
 */
import {mkdirSync,writeFileSync} from 'node:fs';
import {loadDotEnv} from '../src/env.js';
import {loadOcrConfig} from '../src/config.js';
import {fetchImage} from '../src/ocr/imageFetch.js';
import {prepareImage} from '../src/ocr/tiling.js';
import {createClovaProvider} from '../src/ocr/providers/clova.js';
import {OcrService} from '../src/ocr/service.js';

loadDotEnv();
const src=process.argv.find(a=>a.startsWith('--image-url='))?.slice('--image-url='.length);
const product=process.argv.find(a=>a.startsWith('--product='))?.slice('--product='.length);
if(!src||!product||!/^\d+$/.test(product)) throw new Error('Specify --product=<id> and --image-url=<url>');
const pageUrl='https://nol.yanolja.com/ticket/products/'+product;
const cfg=loadOcrConfig();
const bytes=(await fetchImage(src,cfg,{referer:pageUrl,signal:AbortSignal.timeout(15000)})).bytes;
const prepared=await prepareImage(bytes,cfg);
const preflight={stage:'preflight',bytes:bytes.length,width:prepared.naturalWidth,height:prepared.naturalHeight,
  tiles:prepared.tiles.length,scale:prepared.scale,urlConfigured:!!process.env.CLOVA_OCR_INVOKE_URL,secretConfigured:!!process.env.CLOVA_OCR_SECRET};
console.log(JSON.stringify(preflight,null,2));
if(process.argv.includes('--live')){
  const image={materialId:'image-check',src,dataBase64:bytes.toString('base64'),locatorToken:'image-check-token',naturalWidth:prepared.naturalWidth,naturalHeight:prepared.naturalHeight};
  const result=await new OcrService(cfg,createClovaProvider()).run({schemaVersion:'1',requestId:'live-check',context:{performanceId:'nol:'+product,pageUrl},images:[image]});
  const validatorPath=new URL('../../extension/ocr-response.js',import.meta.url).href;
  const {validateOcrResponse}=await import(validatorPath);
  let extensionValidation='passed';
  try{validateOcrResponse(result,'live-check',{performanceId:'nol:'+product},[image]);}catch(e){extensionValidation=e instanceof Error?e.message:'failed';}
  const keywords=/음성|터치|수어|접근성|문의|전화|신청|마감|콜센터|\d{4}-\d{4}/;
  const relevant=result.evidence.filter(e=>keywords.test(e.quote));
  const summary={stage:'live',status:result.materials[0]?.status,reason:result.materials[0]?.reason??null,
    lines:result.evidence.length,extensionValidation,totalMs:result.timings.totalMs,
    relevantLines:relevant.map(e=>({quote:e.quote,box:e.box,needsReview:e.needsReview})),
    accuracy:'정답 전문이 없어 CER·전체 정확도는 산출하지 않음'};
  mkdirSync('bench/results',{recursive:true});
  writeFileSync('bench/results/live-check-image.jpg',bytes);
  writeFileSync('bench/results/live-check.json',JSON.stringify({preflight,summary,result},null,2));
  console.log(JSON.stringify(summary,null,2));
  if(result.materials[0]?.status!=='processed'||extensionValidation!=='passed')process.exitCode=1;
}
