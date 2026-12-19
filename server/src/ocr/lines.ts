/**
 * 단어 → 줄 묶기. 기하 정보(세로 겹침·가로 간격)로 줄을 만들고,
 * CLOVA 의 lineBreak 는 줄 분리에 추가로 사용한다 (다단 배치에서 lineBreak 만으로는 줄이 섞일 수 있음).
 */
import type { OcrLine, OcrWord } from './types.js';

function overlapRatio(a: { y: number; height: number }, b: { y: number; height: number }): number {
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const minH = Math.max(1, Math.min(a.height, b.height));
  return Math.max(0, bottom - top) / minH;
}

function makeLine(words: OcrWord[]): OcrLine {
  const sorted = [...words].sort((a, b) => a.x - b.x);
  const x = Math.min(...sorted.map((w) => w.x));
  const y = Math.min(...sorted.map((w) => w.y));
  const right = Math.max(...sorted.map((w) => w.x + w.width));
  const bottom = Math.max(...sorted.map((w) => w.y + w.height));
  const confs = sorted.map((w) => w.confidence).filter((c): c is number => c !== null);
  return {
    text: sorted.map((w) => w.text).join(' ').replace(/\s+/g, ' ').trim(),
    words: sorted,
    x,
    y,
    width: right - x,
    height: bottom - y,
    minConfidence: confs.length ? Math.min(...confs) : null,
  };
}

export function groupLines(words: OcrWord[]): OcrLine[] {
  const ws = words.filter((w) => w.text.trim().length > 0);
  if (ws.length === 0) return [];

  // 1) 세로로 겹치는 단어끼리 같은 행 후보로 묶는다 (위→아래)
  const rows: OcrWord[][] = [];
  const byY = [...ws].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2));
  for (const w of byY) {
    const row = rows.find((r) => {
      const span = { y: Math.min(...r.map((q) => q.y)), height: 0 };
      span.height = Math.max(...r.map((q) => q.y + q.height)) - span.y;
      return overlapRatio(span, w) >= 0.5;
    });
    if (row) row.push(w);
    else rows.push([w]);
  }

  // 2) 같은 행 안에서 큰 가로 간격(다단 배치) 또는 CLOVA lineBreak 로 줄을 나눈다
  const lines: OcrLine[] = [];
  for (const row of rows) {
    const sorted = [...row].sort((a, b) => a.x - b.x);
    const heights = sorted.map((w) => w.height).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] ?? 10;
    let current: OcrWord[] = [];
    for (const w of sorted) {
      const prev = current[current.length - 1];
      const gap = prev ? w.x - (prev.x + prev.width) : 0;
      if (prev && (gap > medianH * 3 || prev.lineBreakAfter)) {
        lines.push(makeLine(current));
        current = [];
      }
      current.push(w);
    }
    if (current.length) lines.push(makeLine(current));
  }

  return lines.sort((a, b) => a.y - b.y || a.x - b.x);
}

const DIGIT_LIKE = /[0-9０-９]|[일이삼사오육칠팔구십]+\s*(월|일|시|분)|오전|오후|마감|전화|문의/;

export function lineNeedsReview(line: OcrLine, threshold: number): boolean {
  if (!DIGIT_LIKE.test(line.text)) return false;
  return line.minConfidence === null || line.minConfidence < threshold;
}
