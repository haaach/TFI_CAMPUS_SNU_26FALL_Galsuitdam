import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { hostAllowed, loadOcrConfig, type OcrConfig } from '../src/config.js';
import type { OcrRequest } from '../src/ocr/contract.js';
import { checkImageUrl, isPrivateAddress } from '../src/ocr/imageFetch.js';
import { groupLines, lineNeedsReview } from '../src/ocr/lines.js';
import { parseClovaResponse } from '../src/ocr/providers/clova.js';
import { OcrService } from '../src/ocr/service.js';
import { planTiles } from '../src/ocr/tiling.js';
import { OcrError, type OcrWord } from '../src/ocr/types.js';
import { cer, scoreFacts } from '../scripts/metrics.js';
import { FakeOcrProvider } from './fakeProvider.js';

const cfg: OcrConfig = { ...loadOcrConfig({}), maxRetries: 1, providerTimeoutMs: 2000, requestTimeoutMs: 5000 };

it('IPv6 사설·링크 로컬과 16진수 IPv4 매핑 주소를 차단한다',()=>{
 for(const ip of ['::ffff:7f00:1','::ffff:0a00:1','fe90::1','febf::1','0:0:0:0:0:0:0:1','2001:db8::1','not-an-ip'])expect(isPrivateAddress(ip),ip).toBe(true);
 expect(isPrivateAddress('2001:4860:4860::8888')).toBe(false);
});

const word = (text: string, x: number, y: number, w = 40, h = 20, confidence: number | null = 0.99): OcrWord => ({
  text, x, y, width: w, height: h, confidence,
});

async function whitePng(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: '#fff' } }).png().toBuffer();
}

function req(images: OcrRequest['images']): OcrRequest {
  return {
    schemaVersion: '1',
    requestId: 'request-001',
    context: { performanceId: 'nol:001', pageUrl: 'https://tickets.interpark.com/goods/001' },
    images,
  };
}

describe('planTiles', () => {
  it('짧은 이미지는 타일 1개', () => {
    expect(planTiles(1000, 2400, 160)).toEqual([{ index: 0, top: 0, height: 1000, ownStart: 0, ownEnd: 1000 }]);
  });

  it('긴 이미지는 겹쳐 자르고 소유 구간이 빈틈·중복 없이 전체를 덮는다', () => {
    const H = 9000;
    const tiles = planTiles(H, 2400, 160);
    expect(tiles.length).toBe(4);
    expect(tiles[0]!.ownStart).toBe(0);
    expect(tiles.at(-1)!.ownEnd).toBe(H);
    expect(tiles.at(-1)!.top + tiles.at(-1)!.height).toBe(H);
    for (let i = 1; i < tiles.length; i++) {
      const prev = tiles[i - 1]!;
      const t = tiles[i]!;
      expect(t.ownStart).toBe(prev.ownEnd); // 빈틈·중복 없음
      expect(t.top).toBeLessThan(prev.top + prev.height); // 실제로 겹침
      // 소유 경계는 양쪽 타일 안쪽에 있어야 한다
      expect(t.ownStart).toBeGreaterThanOrEqual(t.top);
      expect(prev.ownEnd).toBeLessThanOrEqual(prev.top + prev.height);
    }
  });
});

describe('groupLines', () => {
  it('같은 높이 단어를 한 줄로, 왼→오 순서로 묶는다', () => {
    const lines = groupLines([word('회차', 100, 10), word('음성해설', 10, 12), word('11월', 10, 60)]);
    expect(lines.map((l) => l.text)).toEqual(['음성해설 회차', '11월']);
  });

  it('다단 배치처럼 가로 간격이 크면 줄을 나눈다', () => {
    const lines = groupLines([word('왼쪽', 0, 0), word('오른쪽', 600, 0)]);
    expect(lines).toHaveLength(2);
  });

  it('CLOVA lineBreak 를 반영한다', () => {
    const lines = groupLines([{ ...word('A', 0, 0), lineBreakAfter: true }, word('B', 45, 0)]);
    expect(lines.map((l) => l.text)).toEqual(['A', 'B']);
  });

  it('숫자·날짜가 있는 저신뢰 줄은 확인 필요', () => {
    const [low] = groupLines([word('11월', 0, 0, 40, 20, 0.6), word('28일', 45, 0)]);
    expect(lineNeedsReview(low!, 0.9)).toBe(true);
    const [plain] = groupLines([word('안내', 0, 0, 40, 20, 0.5)]);
    expect(lineNeedsReview(plain!, 0.9)).toBe(false);
  });
});

describe('공급자 응답 파싱', () => {
  it('CLOVA V2 응답', () => {
    const words = parseClovaResponse({
      version: 'V2',
      images: [
        {
          inferResult: 'SUCCESS',
          fields: [
            { inferText: '음성해설', inferConfidence: 0.98, lineBreak: false,
              boundingPoly: { vertices: [{ x: 10, y: 5 }, { x: 90, y: 5 }, { x: 90, y: 30 }, { x: 10, y: 30 }] } },
            { inferText: '안내', inferConfidence: 0.97, lineBreak: true,
              boundingPoly: { vertices: [{ x: 95, y: 5 }, { x: 140, y: 5 }, { x: 140, y: 30 }, { x: 95, y: 30 }] } },
          ],
        },
      ],
    });
    expect(words[0]).toMatchObject({ text: '음성해설', x: 10, y: 5, width: 80, height: 25, confidence: 0.98 });
    expect(words[1]!.lineBreakAfter).toBe(true);
  });

  it('CLOVA 실패 응답은 오류', () => {
    expect(() => parseClovaResponse({ images: [{ inferResult: 'FAILURE', message: 'x' }] })).toThrow(OcrError);
  });
});

describe('이미지 URL 검사 (SSRF 방지)', () => {
  it('사설·루프백·메타데이터 주소 판별', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1']) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['211.233.74.1', '8.8.8.8', '2001:4860::8888']) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it('허용 호스트·https 만 통과', () => {
    expect(checkImageUrl('https://ticketimage.interpark.com/a.jpg', cfg).hostname).toBe('ticketimage.interpark.com');
    for (const bad of [
      'http://ticketimage.interpark.com/a.jpg',
      'https://evil.example/a.jpg',
      'https://interpark.com.evil.example/a.jpg',
      'https://169.254.169.254/latest',
      'https://user:pw@ticketimage.interpark.com/a.jpg',
      'https://ticketimage.interpark.com:8443/a.jpg',
    ]) {
      expect(() => checkImageUrl(bad, cfg), bad).toThrow(OcrError);
    }
  });

  it('hostAllowed 규칙', () => {
    expect(hostAllowed('image.yes24.com', ['.yes24.com'])).toBe(true);
    expect(hostAllowed('yes24.com', ['.yes24.com'])).toBe(true);
    expect(hostAllowed('notyes24.com', ['.yes24.com'])).toBe(false);
    expect(hostAllowed('ticket.yes24.com', ['ticket.yes24.com'])).toBe(true);
  });
});

describe('OcrService', () => {
  it('긴 이미지: 타일 경계의 줄은 한 번만, 원본 좌표로 복원된다', async () => {
    // 원본 3200x10000 → 축소 1600x5000 (scale 0.5) → 타일 3개
    const png = await whitePng(3200, 10000);
    const provider = new FakeOcrProvider((input) => {
      // 모든 타일이 자기 상단 기준 y=2300 (겹침 구간)에 같은 줄을 본다고 가정 + 타일별 고유 줄
      return [word(`tile-h${input.height}`, 10, 100), word('경계줄', 10, input.height - 100)];
    });
    const svc = new OcrService({ ...cfg, tileMaxWidth: 1600, tileHeight: 2400, tileOverlap: 400 }, provider);
    const r = await svc.recognizeBytes(png, AbortSignal.timeout(5000));
    expect(r.prepared.scale).toBe(0.5);
    expect(r.prepared.naturalWidth).toBe(3200);
    expect(r.prepared.tiles.length).toBe(provider.calls);
    // 모든 줄은 원본 이미지 범위 안
    for (const l of r.lines) {
      expect(l.y + l.height).toBeLessThanOrEqual(10000);
      expect(l.x).toBe(20); // 10 / 0.5
    }
    // 같은 원본 위치에 중복 줄이 없다
    const ys = r.lines.map((l) => l.y);
    expect(new Set(ys).size).toBe(ys.length);
  });

  it('일부 이미지 실패: 다른 이미지 결과는 유지, 실패 사유는 구분된다', async () => {
    const png = (await whitePng(400, 300)).toString('base64');
    const failingPng = (await whitePng(300, 300)).toString('base64');
    const provider = new FakeOcrProvider((input) => {
      // 이미지 전처리는 병렬이므로 호출 순서 대신 입력 자체로 성공/실패를 구분한다.
      if (input.width === 400) return [word('음성해설', 10, 10), word('11월', 10, 50), word('28일', 55, 50)];
      throw new OcrError('ocr_timeout', 'slow', false);
    });
    const svc = new OcrService({ ...cfg, providerConcurrency: 1 }, provider);
    const res = await svc.run(
      req([
        { materialId: 'material-2', src: 'https://ticketimage.interpark.com/a.png', dataBase64: png, locatorToken: 'img-1' },
        { materialId: 'material-3', src: 'https://ticketimage.interpark.com/b.png', dataBase64: failingPng },
        { materialId: 'material-4', src: 'https://evil.example/c.png' },
      ]),
    );
    const byId = Object.fromEntries(res.materials.map((m) => [m.id, m]));
    expect(byId['material-2']).toMatchObject({ status: 'processed', fullText: '음성해설\n11월 28일' });
    expect(byId['material-3']).toMatchObject({ status: 'failed', reason: 'ocr_timeout' });
    expect(byId['material-4']).toMatchObject({ status: 'blocked', reason: 'image_host_not_allowed' });
    expect(res.evidence).toHaveLength(2);
    expect(res.evidence[0]).toMatchObject({
      id: 'material-2-ocr-1',
      method: 'ocr',
      sourceLabel: '안내 이미지',
      locator: { kind: 'image', token: 'img-1' },
    });
  });

  it('429 는 재시도 후 성공', async () => {
    const png = (await whitePng(100, 100)).toString('base64');
    const provider = new FakeOcrProvider((_i, call) => {
      if (call === 0) throw new OcrError('ocr_rate_limited', '429', true);
      return [word('문의', 0, 0)];
    });
    const svc = new OcrService(cfg, provider);
    const res = await svc.run(req([{ materialId: 'm', src: 'https://image.yes24.com/x.png', dataBase64: png }]));
    expect(res.materials[0]!.status).toBe('processed');
    expect(provider.calls).toBe(2);
  });

  it('글자가 없는 이미지는 processed + noText', async () => {
    const png = (await whitePng(100, 100)).toString('base64');
    const svc = new OcrService(cfg, new FakeOcrProvider());
    const res = await svc.run(req([{ materialId: 'm', src: 'https://image.yes24.com/x.png', dataBase64: png }]));
    expect(res.materials[0]).toMatchObject({ status: 'processed', noText: true });
  });

  it('디코딩할 수 없는 데이터는 image_unsupported', async () => {
    const svc = new OcrService(cfg, new FakeOcrProvider());
    const res = await svc.run(
      req([{ materialId: 'm', src: 'https://image.yes24.com/x.png', dataBase64: Buffer.from('not an image').toString('base64') }]),
    );
    expect(res.materials[0]).toMatchObject({ status: 'failed', reason: 'image_unsupported' });
  });
});

describe('HTTP 라우트', () => {
  it('인증·요청 검증', async () => {
    const app = await buildApp({ cfg, provider: new FakeOcrProvider(), clientTokens: ['secret-token'] });
    const png = (await whitePng(50, 50)).toString('base64');
    const body = req([{ materialId: 'm', src: 'https://image.yes24.com/x.png', dataBase64: png }]);

    expect((await app.inject({ method: 'POST', url: '/v1/ocr', payload: body })).statusCode).toBe(401);
    const auth = { authorization: 'Bearer secret-token' };
    expect(
      (await app.inject({ method: 'POST', url: '/v1/ocr', headers: auth, payload: { ...body, extra: 1 } })).statusCode,
    ).toBe(400);
    const ok = await app.inject({ method: 'POST', url: '/v1/ocr', headers: auth, payload: body });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ requestId: 'request-001', performanceId: 'nol:001' });
    await app.close();
  });
});

describe('벤치마크 지표', () => {
  it('CER·누락·오생성', () => {
    const r = cer('음성해설 11월 28일', '음성해셜 11월 28일 오후');
    expect(r.substitutions).toBe(1);
    expect(r.insertions).toBe(2);
    expect(r.deletions).toBe(0);
  });

  it('핵심값 재현율과 오생성 날짜', () => {
    const f = scoreFacts('음성해설 11월 28일 오후 3시 문의 00-0000-0000', '음성해설 11월 26일 오후 3시 문의 00-0000-0000');
    expect(f.missing).toEqual(['11월28일']);
    expect(f.fabricated).toEqual(['11월26일']);
    expect(f.recall).toBeCloseTo(2 / 3);
  });
});
