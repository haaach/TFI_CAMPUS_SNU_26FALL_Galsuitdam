/**
 * NAVER CLOVA OCR (General) 어댑터.
 * 문서: https://api.ncloud-docs.com/docs/en/ai-application-service-ocr-ocr (2026-09-17 갱신본 기준)
 *
 * POST {APIGW Invoke URL}  (…/general)
 * Header  X-OCR-SECRET: <secret>
 * Body    { version:"V2", requestId, timestamp, lang:"ko", images:[{format,name,data}] }
 *         — 한 번에 이미지 1장, 최대 50MB. boundingPoly 는 V2 에서만 제공.
 * 응답    images[].inferResult(SUCCESS|FAILURE|ERROR), images[].fields[].{inferText, inferConfidence,
 *         boundingPoly.vertices[{x,y}], lineBreak}
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { boxFromPoints, OcrError, type OcrProvider, type OcrWord, type ProviderInput, type ProviderOutput } from '../types.js';
import { classifyHttpError, classifyNetworkError } from './http.js';

const Vertex = z.object({ x: z.number().optional(), y: z.number().optional() });
const ClovaResponse = z.object({
  images: z
    .array(
      z.object({
        inferResult: z.string(),
        message: z.string().optional(),
        fields: z
          .array(
            z.object({
              inferText: z.string(),
              inferConfidence: z.number().optional(),
              lineBreak: z.boolean().optional(),
              boundingPoly: z.object({ vertices: z.array(Vertex) }).optional(),
            }),
          )
          .optional()
          .default([]),
      }),
    )
    .min(1),
});

export function parseClovaResponse(json: unknown): OcrWord[] {
  const parsed = ClovaResponse.safeParse(json);
  if (!parsed.success) throw new OcrError('ocr_provider_error', 'clova response schema mismatch');
  const img = parsed.data.images[0]!;
  if (img.inferResult !== 'SUCCESS') {
    throw new OcrError('ocr_provider_error', `clova inferResult ${img.inferResult}`);
  }
  const words: OcrWord[] = [];
  for (const f of img.fields) {
    const pts = (f.boundingPoly?.vertices ?? []).map((v) => ({ x: v.x ?? 0, y: v.y ?? 0 }));
    if (pts.length === 0) continue; // 좌표 없는 결과는 근거 위치를 보존할 수 없으므로 제외
    words.push({
      text: f.inferText,
      confidence: f.inferConfidence ?? null,
      ...boxFromPoints(pts),
      lineBreakAfter: f.lineBreak,
    });
  }
  return words;
}

export function createClovaProvider(env: NodeJS.ProcessEnv = process.env): ClovaOcrProvider {
  return new ClovaOcrProvider(env.CLOVA_OCR_INVOKE_URL ?? '', env.CLOVA_OCR_SECRET ?? '');
}

export class ClovaOcrProvider implements OcrProvider {
  readonly name = 'clova';
  constructor(
    private readonly invokeUrl: string,
    private readonly secret: string,
  ) {
    if (!invokeUrl || !secret) throw new Error('CLOVA_OCR_INVOKE_URL / CLOVA_OCR_SECRET 가 필요합니다');
  }

  async recognize(input: ProviderInput): Promise<ProviderOutput> {
    const body = {
      version: 'V2',
      requestId: randomUUID(),
      timestamp: Date.now(),
      lang: 'ko',
      images: [{ format: 'png', name: 'tile', data: input.image.toString('base64') }],
    };
    let res: Response;
    try {
      res = await fetch(this.invokeUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-OCR-SECRET': this.secret },
        body: JSON.stringify(body),
        signal: input.signal,
      });
    } catch (e) {
      throw classifyNetworkError(this.name, e, input.signal);
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw classifyHttpError(this.name, res.status);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch (e) {
      throw classifyNetworkError(this.name, e, input.signal);
    }
    return { words: parseClovaResponse(json), billedUnits: 1 };
  }
}
