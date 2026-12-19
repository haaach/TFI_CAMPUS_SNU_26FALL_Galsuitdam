/**
 * 운영 설정값. 명세 14절: 시간 초과·동시 요청·최대 자료 수의 초기값을 별도 설정 파일에 두고
 * 측정 후 조정한다. 아래 숫자는 측정 전 초기값이며 벤치마크 결과로 갱신한다.
 */
export interface OcrConfig {
  /** 한 요청에서 받을 수 있는 최대 이미지 수 */
  maxImagesPerRequest: number;
  /** 다운로드/업로드 이미지 원본 최대 바이트 */
  maxImageBytes: number;
  /** 원본 이미지 최대 픽셀 수 (디코딩 폭탄 방지) */
  maxImagePixels: number;
  /** OCR 입력용 최대 너비. 이보다 넓으면 비율 유지 축소 */
  tileMaxWidth: number;
  /** 긴 안내 이미지를 자를 타일 높이(축소 후 px) */
  tileHeight: number;
  /** 타일 간 겹침(축소 후 px). 경계에서 문장이 잘리지 않도록 한 줄 이상 높이 확보 */
  tileOverlap: number;
  /** 한 이미지에서 만들 최대 타일 수 (비용 상한) */
  maxTilesPerImage: number;
  /** 이미지 다운로드 시간 제한 */
  fetchTimeoutMs: number;
  /** 공급자 1회 호출 시간 제한 */
  providerTimeoutMs: number;
  /** /v1/ocr 요청 전체 시간 제한 */
  requestTimeoutMs: number;
  /** 429/5xx 재시도 횟수 상한 */
  maxRetries: number;
  /** 서버 전체에서 동시에 진행할 공급자 호출 수 */
  providerConcurrency: number;
  /** 숫자·날짜·전화번호가 포함된 줄의 최소 신뢰도. 미만이면 needsReview */
  reviewConfidenceThreshold: number;
  /** 이미지 다운로드 허용 호스트 (정확히 일치 또는 `.` 로 시작하면 하위 도메인 허용) */
  allowedImageHosts: string[];
  /** Referer 로 전달해도 되는 공연 사이트 호스트 */
  supportedPageHosts: string[];
}

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
const list = (v: string | undefined, d: string[]) =>
  v ? v.split(',').map((s) => s.trim()).filter(Boolean) : d;

export function loadOcrConfig(env: NodeJS.ProcessEnv = process.env): OcrConfig {
  return {
    maxImagesPerRequest: num(env.OCR_MAX_IMAGES, 12),
    maxImageBytes: num(env.OCR_MAX_IMAGE_BYTES, 15 * 1024 * 1024),
    maxImagePixels: num(env.OCR_MAX_IMAGE_PIXELS, 60_000_000),
    tileMaxWidth: num(env.OCR_TILE_MAX_WIDTH, 1600),
    tileHeight: num(env.OCR_TILE_HEIGHT, 2400),
    tileOverlap: num(env.OCR_TILE_OVERLAP, 160),
    maxTilesPerImage: num(env.OCR_MAX_TILES, 12),
    fetchTimeoutMs: num(env.OCR_FETCH_TIMEOUT_MS, 8_000),
    providerTimeoutMs: num(env.OCR_PROVIDER_TIMEOUT_MS, 30_000),
    requestTimeoutMs: num(env.OCR_REQUEST_TIMEOUT_MS, 60_000),
    maxRetries: num(env.OCR_MAX_RETRIES, 1),
    providerConcurrency: num(env.OCR_PROVIDER_CONCURRENCY, 3),
    reviewConfidenceThreshold: num(env.OCR_REVIEW_CONFIDENCE, 0.9),
    // TODO(실사이트 확인): NOL·YES24 상세 안내 이미지가 실제로 서빙되는 CDN 호스트를 조사해 좁힌다.
    allowedImageHosts: list(env.OCR_ALLOWED_IMAGE_HOSTS, [
      '.interpark.com',
      '.nol-universe.com',
      '.yes24.com',
    ]),
    supportedPageHosts: list(env.OCR_SUPPORTED_PAGE_HOSTS, [
      '.interpark.com',
      '.nol-universe.com',
      'nol.yanolja.com',
      'ticket.yes24.com',
    ]),
  };
}

export function hostAllowed(host: string, allow: string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return allow.some((rule) => {
    const r = rule.toLowerCase();
    return r.startsWith('.') ? h === r.slice(1) || h.endsWith(r) : h === r;
  });
}
