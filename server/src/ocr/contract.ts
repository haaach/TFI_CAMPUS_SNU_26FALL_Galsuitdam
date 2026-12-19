/**
 * 확장프로그램(요청 관리자) ↔ 서버 OCR 엔드포인트 데이터 계약.
 * 명세 11.2의 materials / evidence 형식에 맞춘다. 서버와 패널 모두 이 스키마로 검증한다.
 *
 * - 서버는 locator 를 만들지 않는다. 수집기가 보낸 locatorToken 을 그대로 돌려준다.
 * - OCR 좌표(box)는 "원본 이미지 픽셀 좌표"이며 웹페이지 좌표가 아니다 (10.1절).
 */
import { z } from 'zod';

export const OCR_SCHEMA_VERSION = '1';

export const OcrImageInput = z
  .object({
    /** 수집기가 붙인 자료 ID (예: material-2) */
    materialId: z.string().min(1).max(100),
    /** img.currentSrc || img.src. dataBase64 가 없으면 서버가 이 주소에서 내려받는다 */
    src: z.string().url().max(4096),
    /** 수집기가 이미 바이트를 확보한 경우(CDN 이 Referer/쿠키를 요구할 때) base64 로 전달 */
    dataBase64: z.string().max(25 * 1024 * 1024).optional(),
    /** 수집기가 관리하는 이미지 요소 위치 token. 서버는 그대로 되돌려준다 */
    locatorToken: z.string().max(200).optional(),
    /** 페이지에서 본 naturalWidth/Height (진단용) */
    naturalWidth: z.number().int().positive().optional(),
    naturalHeight: z.number().int().positive().optional(),
  })
  .strict();
export type OcrImageInput = z.infer<typeof OcrImageInput>;

export const OcrRequest = z
  .object({
    schemaVersion: z.literal(OCR_SCHEMA_VERSION),
    requestId: z.string().min(1).max(100),
    forceRefresh: z.boolean().optional(),
    context: z
      .object({
        performanceId: z.string().min(1).max(200),
        pageUrl: z.string().url().max(4096),
      })
      .strict(),
    images: z.array(OcrImageInput).min(1),
  })
  .strict();
export type OcrRequest = z.infer<typeof OcrRequest>;

/** 10.1절 자료 상태 중 서버가 판정하는 값. not_present/not_loaded 는 수집기가 판정한다 */
export type MaterialStatus = 'processed' | 'blocked' | 'failed';

/** 이미지 요청·OCR 단계 오류를 구분한다 (10.1절) */
export type OcrFailureReason =
  | 'image_host_not_allowed'
  | 'image_fetch_failed'
  | 'image_fetch_timeout'
  | 'image_too_large'
  | 'image_unsupported'
  | 'ocr_timeout'
  | 'ocr_rate_limited'
  | 'ocr_auth_failed'
  | 'ocr_provider_error'
  | 'request_timeout';

export interface ImageBox {
  /** 원본 이미지 픽셀 좌표 */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrMaterialResult {
  id: string;
  kind: 'image';
  status: MaterialStatus;
  reason?: OcrFailureReason;
  /** processed 인데 글자가 하나도 없으면 true */
  noText?: boolean;
  image?: {
    src: string;
    naturalWidth: number;
    naturalHeight: number;
    /** OCR 입력을 위해 축소한 비율 (1 = 원본) */
    scale: number;
    /** 원본 좌표 기준 타일 범위 */
    tiles: Array<{ index: number; y: number; height: number }>;
  };
  /** 이미지 전체에서 읽은 글 (줄바꿈으로 연결) — "정리하지 못한 안내" 대체 표시용 */
  fullText?: string;
  provider?: string;
  timings?: { fetchMs?: number; preprocessMs?: number; ocrMs?: number };
}

export interface OcrEvidence {
  id: string;
  materialId: string;
  /** OCR 로 읽은 실제 문구 (한 줄) */
  quote: string;
  method: 'ocr';
  sourceLabel: '안내 이미지';
  provider: string;
  locator: { kind: 'image'; token: string | null; src: string };
  /** 원본 이미지 좌표의 줄 박스. 글자 위치 강조는 좌표 변환 검증 후 사용 (10.1절) */
  box: ImageBox;
  /** 줄을 구성하는 단어 신뢰도 중 최소값 (공급자가 주지 않으면 null) */
  minConfidence: number | null;
  /** 숫자·날짜·전화번호가 있고 신뢰도가 낮으면 true (10.2절 확인 필요) */
  needsReview: boolean;
}

export interface OcrResponse {
  schemaVersion: typeof OCR_SCHEMA_VERSION;
  requestId: string;
  performanceId: string;
  materials: OcrMaterialResult[];
  evidence: OcrEvidence[];
  timings: { totalMs: number };
}
