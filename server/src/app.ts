import Fastify, { type FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { timingSafeEqual } from 'node:crypto';
import type { OcrConfig } from './config.js';
import { registerOcrRoutes } from './ocr/route.js';
import { OcrService } from './ocr/service.js';
import {OcrError,type OcrProvider} from './ocr/types.js';
import {createOpenAiProvider,type JsonProvider} from './summary/openai.js';
import {registerSummaryRoutes} from './summary/route.js';
import type {SummaryDiagnostics} from './summary/service.js';
import type {CacheOptions} from './cache.js';
import {ocrCache} from './ocr/cache.js';
import {validPublicInput,type PublicMode} from './public-mode.js';
import type {Quota} from './durable-quota.js';
import {SummaryError} from './summary/openai.js';
import {privacyPolicyHtml} from './privacy.js';

export interface AppOptions {
  cfg: OcrConfig;
  provider: OcrProvider;
  /** 비어 있으면 인증 생략 (로컬 개발 전용) */
  clientTokens: string[];
  logger?: boolean;
  summaryProvider?: JsonProvider;
  summaryDiagnostics?: (diagnostics:SummaryDiagnostics)=>void;
  analysisCache?:CacheOptions;
  publicMode?:PublicMode;
  quota?:Quota;
}

function tokenOk(header: string | undefined, tokens: string[]): boolean {
  const m = /^Bearer (.+)$/.exec(header ?? '');
  if (!m) return false;
  const given = Buffer.from(m[1]!);
  return tokens.some((t) => {
    const b = Buffer.from(t);
    return b.length === given.length && timingSafeEqual(b, given);
  });
}

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  if(opts.publicMode&&!opts.quota)throw Error('Public mode requires durable provider quota');
  const app = Fastify({
    // 요청 본문·URL 을 로그에 남기지 않는다 (명세 14절)
    logger: opts.logger ? { serializers: { req: (r) => ({ method: r.method, route: r.routeOptions?.url }) } } : false,
    // base64 이미지 업로드를 고려한 상한 (대부분은 URL 전달이므로 전체 60MB 로 제한)
    bodyLimit: opts.publicMode?1024*1024:Math.min(60 * 1024 * 1024, Math.ceil(opts.cfg.maxImagesPerRequest * opts.cfg.maxImageBytes * 1.4)),
  });

  await app.register(rateLimit, { max: opts.publicMode?10:30, timeWindow: '1 minute' });

  app.addHook('onRequest', async (req, reply) => {
    if (req.url === '/healthz' || req.url === '/privacy' || opts.clientTokens.length === 0) return;
    if (!tokenOk(req.headers.authorization, opts.clientTokens)) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
  });

  app.get('/healthz', async () => ({ ok: true }));
  app.get('/privacy', async (_req, reply) => reply.type('text/html; charset=utf-8').send(privacyPolicyHtml));

  // 전체 인스턴스 공통 요청 상한. 메모리 기반이므로 재시작과 다중 인스턴스에서 영구 한도가 아니다.
  let periodStart=Date.now();const used={ocr:0,summary:0};
  if(opts.publicMode)app.addHook('preHandler',async(req,reply)=>{
    const route=req.routeOptions.url;if(req.method!=='POST'||!['/v1/ocr','/v1/summary'].includes(route||''))return;
    if(!validPublicInput(req.body,route!))return reply.code(400).send({error:'public_request_not_allowed'});
    if(Date.now()-periodStart>=86_400_000){periodStart=Date.now();used.ocr=0;used.summary=0;}
    const kind=route==='/v1/ocr'?'ocr':'summary',limit=kind==='ocr'?opts.publicMode!.ocrDailyLimit:opts.publicMode!.summaryDailyLimit;
    if(used[kind]>=limit)return reply.code(429).send({error:'public_daily_limit'});
    used[kind]++;
  });

  const provider=opts.quota?{name:opts.provider.name,recognize:async(...args:Parameters<OcrProvider['recognize']>)=>{
    if(!opts.quota!.consume('ocr'))throw new OcrError('ocr_rate_limited','daily OCR quota reached');
    return opts.provider.recognize(...args);
  }}:opts.provider;
  const baseSummary=opts.summaryProvider??createOpenAiProvider();
  const summaryProvider:JsonProvider=opts.quota?{cacheIdentity:baseSummary.cacheIdentity,generate:async(...args)=>{
    if(!opts.quota!.consume('openai'))throw new SummaryError('summary_rate_limited');
    return baseSummary.generate(...args);
  }}:baseSummary;
  if(opts.quota)app.addHook('onClose',async()=>opts.quota!.close());
  const svc = new OcrService(opts.cfg, provider, {
    info: (obj, msg) => app.log.info(obj, msg),
  },ocrCache(opts.analysisCache));
  await registerOcrRoutes(app, svc, opts.cfg,opts.publicMode?2:Infinity);
  await registerSummaryRoutes(app, summaryProvider,opts.summaryDiagnostics,opts.analysisCache);
  return app;
}
