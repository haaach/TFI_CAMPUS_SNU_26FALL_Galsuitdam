import type { OcrFailureReason } from './contract.js';

export interface Point {
  x: number;
  y: number;
}

/** 공급자 응답을 정규화한 단어. 좌표는 공급자에 보낸 입력 이미지(타일) 기준 */
export interface OcrWord {
  text: string;
  confidence: number | null;
  /** 축 정렬 박스 */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 공급자가 줄바꿈 정보를 주면 사용 (CLOVA lineBreak) */
  lineBreakAfter?: boolean;
}

export interface OcrLine {
  text: string;
  words: OcrWord[];
  x: number;
  y: number;
  width: number;
  height: number;
  minConfidence: number | null;
}

export interface ProviderInput {
  image: Buffer;
  mime: 'image/png';
  width: number;
  height: number;
  signal: AbortSignal;
}

export interface ProviderOutput {
  words: OcrWord[];
  /** 과금 단위 수 (CLOVA: 호출 1건) */
  billedUnits: number;
}

export interface OcrProvider {
  readonly name: string;
  recognize(input: ProviderInput): Promise<ProviderOutput>;
}

export class OcrError extends Error {
  constructor(
    public readonly reason: OcrFailureReason,
    message: string,
    /** 재시도해도 되는 오류인지 */
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'OcrError';
  }
}

export function boxFromPoints(points: Point[]): { x: number; y: number; width: number; height: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
