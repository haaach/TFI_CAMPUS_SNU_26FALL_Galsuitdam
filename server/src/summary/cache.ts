import {createHash} from 'node:crypto';
import {z} from 'zod';
import {Field,type SummaryInput} from './contract.js';
import {approvedPromptHash} from './prompts.js';
import {fieldReasons} from './validation.js';
import {presentationReasons} from './presentation.js';
import {coverageRequirements,missingCoverage} from './coverage.js';
import {LocalCache,type CacheOptions} from '../cache.js';
import type {summarizeWithEvidence} from './service.js';

export type SummaryResult=Awaited<ReturnType<typeof summarizeWithEvidence>>;
const Result=z.object({schemaVersion:z.literal('1'),requestId:z.string(),performanceId:z.string(),analysisStatus:z.enum(['complete','partial']),
  fields:z.array(Field.extend({id:z.string(),evidenceIds:z.array(z.string()).min(1)})).max(32),rejectedCount:z.number().int().nonnegative(),
  checkedMaterialIds:z.array(z.string()),timings:z.object({totalMs:z.number().nonnegative()})});
export function summaryCache(options:CacheOptions={}){return new LocalCache<SummaryResult>('summary',value=>{const parsed=Result.safeParse(value);return parsed.success?parsed.data:undefined;},options);}
// 순서·원문·OCR 배치 좌표는 보존하고 요청마다 달라지는 ID와 페이지 위치 토큰만 분리한다.
export function canonicalSummary(input:SummaryInput){
  const materialIds=input.materials.map(m=>m.id),evidenceIds=input.evidence.map(e=>e.id),url=new URL(input.context.pageUrl);
  const canonical:SummaryInput={schemaVersion:'1',requestId:'cached-analysis',collectionComplete:input.collectionComplete!==false,context:{performanceId:input.context.performanceId,pageUrl:url.origin+url.pathname.replace(/\/$/,'')},
    materials:input.materials.map((m,i)=>({id:'m'+i,status:m.status})),
    evidence:input.evidence.map((e,i)=>({id:'e'+i,materialId:'m'+materialIds.indexOf(e.materialId),method:e.method,quote:e.quote,needsReview:e.needsReview===true,...(e.method==='ocr'&&e.box?{box:e.box}:{})}))};
  const restore=(result:SummaryResult)=>({...result,requestId:input.requestId,performanceId:input.context.performanceId,
    fields:result.fields.map(f=>({...f,evidenceIds:f.evidenceIds.map(id=>evidenceIds[Number(id.slice(1))]!),citations:f.citations.map(c=>({...c,evidenceId:evidenceIds[Number(c.evidenceId.slice(1))]!}))})),
    checkedMaterialIds:result.checkedMaterialIds.map(id=>materialIds[Number(id.slice(1))]!)});
  return {canonical,restore,key:(model:string)=>createHash('sha256').update(JSON.stringify({version:13,promptHash:approvedPromptHash,model,input:canonical})).digest('hex')};
}
export function validCachedSummary(result:SummaryResult,input:SummaryInput){
  const parsed=Result.safeParse(result);if(!parsed.success||result.performanceId!==input.context.performanceId)return false;
  const processed=input.materials.filter(m=>m.status==='processed').map(m=>m.id),known=new Set(input.evidence.map(e=>e.id));
  if(result.checkedMaterialIds.length!==processed.length||new Set(result.checkedMaterialIds).size!==processed.length||processed.some(id=>!result.checkedMaterialIds.includes(id)))return false;
  if(new Set(result.fields.map(f=>f.id)).size!==result.fields.length)return false;
  if(result.fields.some(f=>fieldReasons(f,input).length||presentationReasons(f).length||f.evidenceIds.some(id=>!known.has(id)||!f.citations.some(c=>c.evidenceId===id))||f.citations.some(c=>!f.evidenceIds.includes(c.evidenceId))))return false;
  return result.analysisStatus!=='complete'||!missingCoverage(coverageRequirements(input),result.fields).length;
}
