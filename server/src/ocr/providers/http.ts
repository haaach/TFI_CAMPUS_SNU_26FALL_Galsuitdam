import { OcrError } from '../types.js';

/** 공급자 HTTP 상태를 공통 오류 코드로 분류한다 */
export function classifyHttpError(provider: string, status: number): OcrError {
  if (status === 401 || status === 403) return new OcrError('ocr_auth_failed', `${provider} auth ${status}`);
  if (status === 429) return new OcrError('ocr_rate_limited', `${provider} rate limited`, true);
  if (status === 408 || status === 504) return new OcrError('ocr_timeout', `${provider} timeout ${status}`, true);
  if (status === 413) return new OcrError('image_too_large', `${provider} payload too large`);
  if (status === 415) return new OcrError('image_unsupported', `${provider} unsupported media`);
  return new OcrError('ocr_provider_error', `${provider} http ${status}`, status >= 500);
}

export function classifyNetworkError(provider: string, e: unknown, signal: AbortSignal): OcrError {
  if (e instanceof OcrError) return e;
  if (signal.aborted) return new OcrError('ocr_timeout', `${provider} aborted/timeout`, true);
  return new OcrError('ocr_provider_error', `${provider} network error`, true);
}
