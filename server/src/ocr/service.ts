/**
 * OCR 처리 흐름: 이미지 확보 → 축소·분할 → 공급자 호출(재시도·동시성 제한) → 줄 묶기 → 원본 좌표 복원 → 근거 생성.
 * 이미지마다 성공/실패를 따로 기록해 일부 실패를 표현한다 (명세 10.1, A1).
 */
import { hostAllowed, type OcrConfig } from '../config.js';
import type {
  OcrEvidence,
  OcrFailureReason,
  OcrImageInput,
  OcrMaterialResult,
  OcrRequest,
  OcrResponse,
} from './contract.js';
import { OCR_SCHEMA_VERSION } from './contract.js';
import { anySignal, fetchImage } from './imageFetch.js';
import { groupLines, lineNeedsReview } from './lines.js';
import { prepareImage, type PreparedImage } from './tiling.js';
import { OcrError, type OcrLine, type OcrProvider } from './types.js';
import {createHash} from 'node:crypto';
import type {LocalCache} from '../cache.js';

export interface OcrLogger {
  /** 민감 데이터(원문·이미지·URL) 없이 단계·오류 코드·소요 시간만 남긴다 (명세 14절) */
  info(obj: Record<string, unknown>, msg: string): void;
}

class Semaphore {
  private queue: Array<() => void> = [];
  private active = 0;
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });

/** 원본 이미지 좌표의 줄 목록 */
export interface RecognizedImage {
  prepared: Omit<PreparedImage, 'tiles'> & { tiles: Array<{ index: number; y: number; height: number }> };
  lines: OcrLine[];
  billedUnits: number;
  ocrMs: number;
  preprocessMs: number;
}

export class OcrService {
  private readonly sem: Semaphore;

  constructor(
    private readonly cfg: OcrConfig,
    private readonly provider: OcrProvider,
    private readonly log: OcrLogger = { info: () => {} },
    private readonly cache?:LocalCache<RecognizedImage>,
  ) {
    this.sem = new Semaphore(cfg.providerConcurrency);
  }

  get providerName() {
    return this.provider.name;
  }

  private async callProvider(png: Buffer, width: number, height: number, outer: AbortSignal) {
    for (let attempt = 0; ; attempt++) {
      const perCall = AbortSignal.timeout(this.cfg.providerTimeoutMs);
      try {
        return await this.sem.run(() =>
          this.provider.recognize({ image: png, mime: 'image/png', width, height, signal: anySignal([outer, perCall]) }),
        );
      } catch (e) {
        const err =
          e instanceof OcrError
            ? e
            : new OcrError(perCall.aborted ? 'ocr_timeout' : 'ocr_provider_error', 'provider failure', true);
        if (outer.aborted) throw new OcrError('request_timeout', 'request deadline exceeded');
        if (!err.retryable || attempt >= this.cfg.maxRetries) throw err;
        await sleep(500 * 2 ** attempt + Math.random() * 250, outer);
      }
    }
  }

  /** 이미지 바이트 하나를 OCR 하여 원본 좌표 기준 줄 목록을 만든다 (벤치마크에서도 사용) */
  async recognizeBytes(bytes: Buffer, signal: AbortSignal,forceRefresh=false): Promise<RecognizedImage> {
    if(signal.aborted)throw new OcrError('request_timeout','request deadline exceeded');
    const key=createHash('sha256').update(JSON.stringify({version:1,provider:this.provider.name,config:this.cfg})).update(bytes).digest('hex');
    const cached=forceRefresh?undefined:await this.cache?.get(key);
    if(cached)return {...cached,billedUnits:0,ocrMs:0,preprocessMs:0};
    const t0 = Date.now();
    const prepared = await prepareImage(bytes, this.cfg);
    const preprocessMs = Date.now() - t0;

    const t1 = Date.now();
    const perTile = await Promise.all(
      prepared.tiles.map(async (tile) => {
        const out = await this.callProvider(tile.png, tile.width, tile.height, signal);
        // 타일 좌표에서 줄을 만들고, 소유 구간에 중심이 있는 줄만 채택한 뒤 원본 좌표로 복원
        const lines = groupLines(out.words)
          .filter((l) => {
            const cy = tile.top + l.y + l.height / 2;
            return cy >= tile.ownStart && cy < tile.ownEnd;
          })
          .map((l) => toOriginal(l, tile.top, prepared.scale));
        return { lines, billed: out.billedUnits };
      }),
    );
    const ocrMs = Date.now() - t1;

    const lines = perTile.flatMap((t) => t.lines).sort((a, b) => a.y - b.y || a.x - b.x);
    const { tiles, ...rest } = prepared;
    const result:RecognizedImage = {
      prepared: {
        ...rest,
        tiles: tiles.map((t) => ({
          index: t.index,
          y: Math.round(t.top / prepared.scale),
          height: Math.round(t.height / prepared.scale),
        })),
      },
      lines,
      billedUnits: perTile.reduce((s, t) => s + t.billed, 0),
      ocrMs,
      preprocessMs,
    };
    if(!signal.aborted)await this.cache?.set(key,result);
    return result;
  }

  private async processImage(
    img: OcrImageInput,
    req: OcrRequest,
    signal: AbortSignal,
  ): Promise<{ material: OcrMaterialResult; evidence: OcrEvidence[] }> {
    const base: OcrMaterialResult = { id: img.materialId, kind: 'image', status: 'failed', provider: this.provider.name };
    const timings: NonNullable<OcrMaterialResult['timings']> = {};
    try {
      let bytes: Buffer;
      const tf = Date.now();
      if (img.dataBase64) {
        bytes = Buffer.from(img.dataBase64, 'base64');
        if (bytes.length === 0) throw new OcrError('image_unsupported', 'empty data');
        if (bytes.length > this.cfg.maxImageBytes) throw new OcrError('image_too_large', 'upload over limit');
      } else {
        const pageHost = safeHost(req.context.pageUrl);
        const referer =
          pageHost && hostAllowed(pageHost, this.cfg.supportedPageHosts) ? req.context.pageUrl : undefined;
        bytes = (await fetchImage(img.src, this.cfg, { referer, signal })).bytes;
        timings.fetchMs = Date.now() - tf;
      }

      const r = await this.recognizeBytes(bytes, signal,req.forceRefresh);
      timings.preprocessMs = r.preprocessMs;
      timings.ocrMs = r.ocrMs;

      const evidence: OcrEvidence[] = r.lines.map((line, i) => ({
        id: `${img.materialId}-ocr-${i + 1}`,
        materialId: img.materialId,
        quote: line.text,
        method: 'ocr',
        sourceLabel: '안내 이미지',
        provider: this.provider.name,
        locator: { kind: 'image', token: img.locatorToken ?? null, src: img.src },
        box: { x: line.x, y: line.y, width: line.width, height: line.height },
        minConfidence: line.minConfidence,
        needsReview: lineNeedsReview(line, this.cfg.reviewConfidenceThreshold),
      }));

      return {
        material: {
          ...base,
          status: 'processed',
          ...(r.lines.length === 0 ? { noText: true } : {}),
          image: {
            src: img.src,
            naturalWidth: r.prepared.naturalWidth,
            naturalHeight: r.prepared.naturalHeight,
            scale: r.prepared.scale,
            tiles: r.prepared.tiles,
          },
          fullText: r.lines.map((l) => l.text).join('\n'),
          timings,
        },
        evidence,
      };
    } catch (e) {
      const reason: OcrFailureReason =
        e instanceof OcrError ? e.reason : signal.aborted ? 'request_timeout' : 'ocr_provider_error';
      this.log.info({ stage: 'ocr_image', reason, provider: this.provider.name, ...timings }, 'ocr image failed');
      return {
        material: {
          ...base,
          status: reason === 'image_host_not_allowed' ? 'blocked' : 'failed',
          reason,
          timings,
        },
        evidence: [],
      };
    }
  }

  async run(req: OcrRequest, outerSignal?: AbortSignal): Promise<OcrResponse> {
    const t0 = Date.now();
    const deadline = AbortSignal.timeout(this.cfg.requestTimeoutMs);
    const signal = outerSignal ? anySignal([outerSignal, deadline]) : deadline;

    const results = await Promise.all(req.images.map((img) => this.processImage(img, req, signal)));
    const totalMs = Date.now() - t0;
    this.log.info(
      {
        stage: 'ocr_request',
        provider: this.provider.name,
        images: req.images.length,
        processed: results.filter((r) => r.material.status === 'processed').length,
        totalMs,
      },
      'ocr request done',
    );
    return {
      schemaVersion: OCR_SCHEMA_VERSION,
      requestId: req.requestId,
      performanceId: req.context.performanceId,
      materials: results.map((r) => r.material),
      evidence: results.flatMap((r) => r.evidence),
      timings: { totalMs },
    };
  }
}

function toOriginal(l: OcrLine, tileTop: number, scale: number): OcrLine {
  const map = <T extends { x: number; y: number; width: number; height: number }>(b: T): T => ({
    ...b,
    x: Math.round(b.x / scale),
    y: Math.round((b.y + tileTop) / scale),
    width: Math.round(b.width / scale),
    height: Math.round(b.height / scale),
  });
  return { ...map(l), words: l.words.map(map) };
}

function safeHost(u: string): string | null {
  try {
    return new URL(u).hostname;
  } catch {
    return null;
  }
}
