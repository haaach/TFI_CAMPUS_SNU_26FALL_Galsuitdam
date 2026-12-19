/**
 * 공급자 비교 지표 (명세 14절: 한글·숫자 정확도, 누락·오생성, 처리 지연·비용).
 */

/** 공백 제거 + NFC 정규화. 줄바꿈·띄어쓰기 차이는 오류로 세지 않는다 */
export function normalize(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, '');
}

export interface EditCounts {
  substitutions: number;
  deletions: number; // 정답에 있는데 OCR 에 없음 → 누락
  insertions: number; // OCR 에 있는데 정답에 없음 → 오생성
}

/** 문자 단위 Levenshtein + 연산 종류 역추적 */
export function editCounts(ref: string, hyp: string): EditCounts {
  const a = [...ref];
  const b = [...hyp];
  const n = a.length;
  const m = b.length;
  const d: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = 0; i <= n; i++) d[i]![0] = i;
  for (let j = 0; j <= m; j++) d[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
    }
  }
  const c: EditCounts = { substitutions: 0, deletions: 0, insertions: 0 };
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] !== b[j - 1]) c.substitutions++;
      i--;
      j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) {
      c.deletions++;
      i--;
    } else {
      c.insertions++;
      j--;
    }
  }
  return c;
}

export function cer(ref: string, hyp: string): { cer: number } & EditCounts {
  const r = normalize(ref);
  const h = normalize(hyp);
  const e = editCounts(r, h);
  return { ...e, cer: r.length ? (e.substitutions + e.deletions + e.insertions) / r.length : h.length ? 1 : 0 };
}

/** 날짜·시각·전화번호처럼 접근성 안내에서 틀리면 안 되는 값 */
const CRITICAL_PATTERNS: RegExp[] = [
  /\d{1,2}\s*월\s*\d{1,2}\s*일/g,
  /\d{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}/g,
  /\d{1,2}[.\-/]\d{1,2}\s*\([월화수목금토일]\)/g,
  /(오전|오후)\s*\d{1,2}\s*시(\s*\d{1,2}\s*분)?/g,
  /\d{1,2}:\d{2}/g,
  /\d{2,4}-\d{3,4}-\d{4}/g,
];

export function extractCritical(text: string): string[] {
  const out = new Set<string>();
  for (const p of CRITICAL_PATTERNS) for (const m of text.matchAll(p)) out.add(normalize(m[0]));
  return [...out];
}

export interface FactScore {
  /** 정답 핵심값 중 OCR 결과에 그대로 있는 비율 */
  recall: number;
  missing: string[];
  /** OCR 결과의 날짜·시각·전화번호 중 정답에 없는 값 (오생성/오인식) */
  fabricated: string[];
}

export function scoreFacts(gtText: string, hyp: string, facts?: string[]): FactScore {
  const expected = (facts && facts.length ? facts.map(normalize) : extractCritical(gtText));
  const h = normalize(hyp);
  const missing = expected.filter((f) => !h.includes(f));
  const g = normalize(gtText);
  const fabricated = extractCritical(hyp).filter((f) => !g.includes(f));
  return { recall: expected.length ? 1 - missing.length / expected.length : 1, missing, fabricated };
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
}
