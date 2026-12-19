import type { FastifyInstance } from 'fastify';
import type { OcrConfig } from '../config.js';
import { OcrRequest } from './contract.js';
import type { OcrService } from './service.js';

export async function registerOcrRoutes(app: FastifyInstance, svc: OcrService, cfg: OcrConfig, maxConcurrent=Infinity) {
  let running=0;
  app.post('/v1/ocr', async (request, reply) => {
    const parsed = OcrRequest.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', issues: parsed.error.issues.map((i) => i.path.join('.')) });
    }
    if (parsed.data.images.length > cfg.maxImagesPerRequest) {
      return reply.code(413).send({ error: 'too_many_images', max: cfg.maxImagesPerRequest });
    }
    const ids = new Set(parsed.data.images.map((i) => i.materialId));
    if (ids.size !== parsed.data.images.length) {
      return reply.code(400).send({ error: 'duplicate_material_id' });
    }

    if(running>=maxConcurrent)return reply.code(429).send({error:'ocr_busy'});
    running++;

    // 클라이언트가 연결을 끊으면(패널 닫힘·재시도로 무효화) 진행 중 공급자 호출도 중단한다
    // 주의: request.raw 의 'close' 는 본문을 다 읽으면 발생하므로 쓰면 안 된다. 응답 소켓 종료로 판단한다.
    const ctrl = new AbortController();
    reply.raw.on('close', () => {
      if (!reply.raw.writableEnded) ctrl.abort();
    });
    try{return await svc.run(parsed.data, ctrl.signal);}finally{running--;}
  });
}
