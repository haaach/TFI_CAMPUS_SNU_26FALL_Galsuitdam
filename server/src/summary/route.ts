import type {FastifyInstance} from 'fastify';
import {SummaryRequest} from './contract.js';
import {SummaryError,type JsonProvider} from './openai.js';
import {summarizeWithEvidence,type SummaryDiagnostics} from './service.js';
import {canonicalSummary,summaryCache,validCachedSummary,type SummaryResult} from './cache.js';
import type {CacheOptions} from '../cache.js';
export async function registerSummaryRoutes(app:FastifyInstance,provider:JsonProvider,diagnose?:(d:SummaryDiagnostics)=>void,cacheOptions:CacheOptions={}){
  let running=0;
  const cache=summaryCache(cacheOptions);
  const jobs=new Map<string,{ctrl:AbortController;promise:Promise<SummaryResult>;clients:number}>();
  app.addHook('onClose',async()=>{for(const job of jobs.values())job.ctrl.abort();});
  app.post('/v1/summary',{bodyLimit:800000},async(request,reply)=>{
    const parsed=SummaryRequest.safeParse(request.body);
    if(!parsed.success)return reply.code(400).send({error:'invalid_summary_request'});
    const input=parsed.data,materials=new Map(input.materials.map(m=>[m.id,m]));
    if(materials.size!==input.materials.length||new Set(input.evidence.map(e=>e.id)).size!==input.evidence.length||
      input.evidence.some(e=>materials.get(e.materialId)?.status!=='processed')||input.evidence.reduce((n,e)=>n+e.quote.length,0)>120000){
      return reply.code(400).send({error:'invalid_summary_evidence'});
    }
    const {canonical,restore,key:makeKey}=canonicalSummary(input),key=makeKey(provider.cacheIdentity||'custom-provider');
    const existing=input.forceRefresh?undefined:await cache.get(key);
    const hit=!!existing&&validCachedSummary(existing,canonical);
    app.log.info({event:'summary_cache',status:hit?'hit':input.forceRefresh?'refresh':'miss',fingerprint:key,materialCount:input.materials.length,evidenceCount:input.evidence.length},'summary cache');
    if(existing&&hit)return {...restore(existing),cacheHit:true};
    // 같은 분석의 동시 요청은 공유하되, 강제 재분석은 기존 분석과 섞지 않는다.
    const jobKey=key+(input.forceRefresh?':refresh':':normal');
    let job=jobs.get(jobKey);
    if(job?.ctrl.signal.aborted)job=undefined;
    if(!job){
      if(running>=2)return reply.code(429).send({error:'summary_busy'});
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),120000);
      running++;
      const created={ctrl,clients:0,promise:null as unknown as Promise<SummaryResult>};
      created.promise=(async()=>{
        try{
          let optionalTimedOut=false;
          const result=await summarizeWithEvidence(canonical,provider,ctrl.signal,d=>{optionalTimedOut=d.coverage?.repairFailureCode==='summary_optional_timeout';app.log.info({event:'summary_validation',...d},'summary validation');diagnose?.(d);});
          if(canonical.collectionComplete===false||canonical.materials.some(m=>m.status!=='processed'))result.analysisStatus='partial';
          if(!ctrl.signal.aborted&&result.fields.length){
            const previous=await cache.get(key);
            if(previous?.analysisStatus!=='complete'||result.analysisStatus==='complete')await cache.set(key,result,optionalTimedOut?5*60_000:undefined);
          }
          return result;
        }finally{clearTimeout(timer);running--;if(jobs.get(jobKey)===created)jobs.delete(jobKey);}
      })();
      job=created;jobs.set(jobKey,job);
    }
    job.clients++;let released=false;
    const release=()=>{if(released)return;released=true;if(--job!.clients===0)job!.ctrl.abort();};
    reply.raw.on('close',()=>{if(!reply.raw.writableEnded)release();});
    try{
      return {...restore(await job.promise),cacheHit:false};
    }
    catch(e){const error=job.ctrl.signal.aborted?'summary_timeout':e instanceof SummaryError?e.code:'summary_failed';app.log.warn({event:'summary_failure',code:error},'summary failed');return reply.code(502).send({error});}
    finally{release();}
  });
}
