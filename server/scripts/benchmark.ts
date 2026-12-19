/**
 * CLOVA OCR 정확도·지연·비용 측정 (명세 14절: 한글·숫자 정확도, 누락·오생성, 처리 지연·비용).
 *
 *   npm run bench -- [--dataset bench/dataset] [--runs 1]
 *
 * 데이터셋: ../docs/testing.md 참고. 이미지마다 같은 이름의 .gt.txt(정답 전문)가 필요하고,
 * 선택적으로 .facts.json(반드시 맞아야 하는 값 배열)을 둔다.
 * 결과: bench/results/<timestamp>.md, .json
 *
 * 실제 서비스와 같은 전처리(축소·타일 분할)를 거쳐 CLOVA OCR 을 호출한다.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { loadOcrConfig } from '../src/config.js';
import { loadDotEnv } from '../src/env.js';
import { createClovaProvider } from '../src/ocr/providers/clova.js';
import { OcrService } from '../src/ocr/service.js';
import { cer, percentile, scoreFacts } from './metrics.js';

loadDotEnv();

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ''), process.argv[i + 1] ?? '');
const datasetDir = args.get('dataset') ?? 'bench/dataset';
const runs = Number(args.get('runs') ?? 1);

// CLOVA 단가는 요금제(구간별)에 따라 다르므로 환경변수로 넣는다 (호출 1건당 원화)
const PRICE_KRW = process.env.CLOVA_PRICE_KRW_PER_CALL ? Number(process.env.CLOVA_PRICE_KRW_PER_CALL) : null;

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tif', '.tiff']);
const samples = readdirSync(datasetDir)
  .filter((f) => IMAGE_EXT.has(extname(f).toLowerCase()))
  .map((f) => {
    const stem = join(datasetDir, basename(f, extname(f)));
    const gtPath = `${stem}.gt.txt`;
    if (!existsSync(gtPath)) return null;
    const factsPath = `${stem}.facts.json`;
    return {
      name: f,
      bytes: readFileSync(join(datasetDir, f)),
      gt: readFileSync(gtPath, 'utf8'),
      facts: existsSync(factsPath) ? (JSON.parse(readFileSync(factsPath, 'utf8')) as string[]) : undefined,
    };
  })
  .filter((s): s is NonNullable<typeof s> => s !== null);

if (samples.length === 0) {
  console.error(`${datasetDir} 에 (이미지 + .gt.txt) 쌍이 없습니다. ../docs/testing.md 를 참고하세요.`);
  process.exit(1);
}

interface Row {
  sample: string;
  run: number;
  ok: boolean;
  error?: string;
  cer?: number;
  deletions?: number;
  insertions?: number;
  substitutions?: number;
  refChars?: number;
  factRecall?: number;
  missing?: string[];
  fabricated?: string[];
  ms: number;
  billedUnits?: number;
}

const cfg = loadOcrConfig();
const svc = new OcrService(cfg, createClovaProvider());
const rows: Row[] = [];

for (const s of samples) {
  for (let run = 1; run <= runs; run++) {
    const t0 = Date.now();
    try {
      const r = await svc.recognizeBytes(s.bytes, AbortSignal.timeout(cfg.requestTimeoutMs));
      const text = r.lines.map((l) => l.text).join('\n');
      const c = cer(s.gt, text);
      const f = scoreFacts(s.gt, text, s.facts);
      rows.push({
        sample: s.name,
        run,
        ok: true,
        cer: c.cer,
        deletions: c.deletions,
        insertions: c.insertions,
        substitutions: c.substitutions,
        refChars: [...s.gt.replace(/\s+/g, '')].length,
        factRecall: f.recall,
        missing: f.missing,
        fabricated: f.fabricated,
        ms: Date.now() - t0,
        billedUnits: r.billedUnits,
      });
      console.log(`${s.name} #${run} CER=${(c.cer * 100).toFixed(2)}% facts=${(f.recall * 100).toFixed(0)}% ${Date.now() - t0}ms`);
    } catch (e) {
      rows.push({ sample: s.name, run, ok: false, error: (e as any).reason ?? String(e), ms: Date.now() - t0 });
      console.log(`${s.name} #${run} 실패: ${(e as any).reason ?? e}`);
    }
  }
}

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const ok = rows.filter((r) => r.ok);
const ref = ok.reduce((s, r) => s + (r.refChars ?? 0), 0) || 1;
const billed = ok.reduce((s, r) => s + (r.billedUnits ?? 0), 0);

let md = `# CLOVA OCR 측정 결과\n\n- 실행 시각: ${new Date().toISOString()}\n- 샘플: ${samples.length}개 × ${runs}회\n- 전처리: 최대 너비 ${cfg.tileMaxWidth}px, 타일 높이 ${cfg.tileHeight}px, 겹침 ${cfg.tileOverlap}px\n\n`;
md += `| 성공률 | 평균 CER | 누락(삭제) 비율 | 오생성(삽입) 비율 | 핵심값 재현율 | 핵심값 오생성 수 | 지연 p50 | 지연 p95 | 호출 수 | 추정 비용(원) |\n|---|---|---|---|---|---|---|---|---|---|\n`;
md += `| ${pct(ok.length / rows.length)} | ${pct(ok.reduce((s, r) => s + r.cer!, 0) / (ok.length || 1))} | ${pct(ok.reduce((s, r) => s + r.deletions!, 0) / ref)} | ${pct(ok.reduce((s, r) => s + r.insertions!, 0) / ref)} | ${pct(ok.reduce((s, r) => s + r.factRecall!, 0) / (ok.length || 1))} | ${ok.reduce((s, r) => s + r.fabricated!.length, 0)} | ${percentile(ok.map((r) => r.ms), 50)}ms | ${percentile(ok.map((r) => r.ms), 95)}ms | ${billed} | ${PRICE_KRW === null ? '단가 미설정' : Math.round(billed * PRICE_KRW)} |\n`;
md += `\n## 샘플별 상세\n\n| 샘플 | 회차 | CER | 핵심값 재현율 | 누락된 핵심값 | 오생성 핵심값 | 지연 | 오류 |\n|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) {
  md += `| ${r.sample} | ${r.run} | ${r.ok ? pct(r.cer!) : '-'} | ${r.ok ? pct(r.factRecall!) : '-'} | ${(r.missing ?? []).join(', ')} | ${(r.fabricated ?? []).join(', ')} | ${r.ms}ms | ${r.error ?? ''} |\n`;
}
md += `\n> CER·누락·오생성은 공백을 제거한 문자 단위. 핵심값은 .facts.json 이 있으면 그것을, 없으면 정답에서 날짜·시각·전화번호 패턴을 자동 추출해 사용.\n`;

mkdirSync('bench/results', { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
writeFileSync(`bench/results/${stamp}.md`, md);
writeFileSync(`bench/results/${stamp}.json`, JSON.stringify(rows, null, 2));
console.log(`\n결과 저장: bench/results/${stamp}.md`);
