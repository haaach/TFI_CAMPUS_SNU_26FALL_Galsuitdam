/**
 * 이미지 URL 다운로드. 명세 14절: 허용 출처와 리다이렉트를 검사하고 내부망 주소 등 임의 URL 요청을 차단한다.
 *
 * - https 만 허용, 허용 호스트 목록 일치 필수
 * - 리다이렉트는 수동으로 따라가며 매 단계 호스트를 다시 검사
 * - DNS 조회 결과(연결 시점)가 사설/루프백/링크로컬이면 연결 차단 → DNS rebinding 방지
 * - 크기 상한을 스트리밍 중에 검사
 */
import { lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch } from 'undici';
import { hostAllowed, type OcrConfig } from '../config.js';
import { OcrError } from './types.js';

const MAX_REDIRECTS = 3;
const globalV6=new BlockList();globalV6.addSubnet('2000::',3,'ipv6');
const reservedV6=new BlockList();reservedV6.addSubnet('2001:db8::',32,'ipv6');

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // 링크로컬, 클라우드 메타데이터
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if(isIP(ip)!==6)return true;
  // IPv4 매핑 주소와 링크 로컬 전체를 비롯해 전역 유니캐스트 외의 IPv6는 보수적으로 차단한다.
  return !globalV6.check(ip,'ipv6')||reservedV6.check(ip,'ipv6');
}

/** 연결 직전 DNS 결과를 검사하는 lookup. 사설 주소로 해석되면 연결하지 않는다. */
const guardedLookup: typeof dnsLookup = ((hostname: string, options: any, callback: any) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses as unknown as Array<{ address: string; family: number }>;
    const bad = list.find((a) => isPrivateAddress(a.address));
    if (bad || list.length === 0) {
      return callback(Object.assign(new Error('blocked private address'), { code: 'E_BLOCKED_ADDRESS' }));
    }
    if (options?.all) return callback(null, list);
    const first = list[0]!;
    return callback(null, first.address, first.family);
  });
}) as typeof dnsLookup;

const agent = new Agent({ connect: { lookup: guardedLookup }, maxRedirections: 0 });

export function checkImageUrl(raw: string, cfg: OcrConfig): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new OcrError('image_host_not_allowed', 'invalid url');
  }
  if (url.protocol !== 'https:') throw new OcrError('image_host_not_allowed', 'https only');
  if (url.username || url.password) throw new OcrError('image_host_not_allowed', 'credentials in url');
  if (isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new OcrError('image_host_not_allowed', 'ip literal');
  if (url.port && url.port !== '443') throw new OcrError('image_host_not_allowed', 'non-standard port');
  if (!hostAllowed(url.hostname, cfg.allowedImageHosts)) {
    throw new OcrError('image_host_not_allowed', 'host not in allowlist');
  }
  return url;
}

export interface FetchedImage {
  bytes: Buffer;
  contentType: string | null;
  finalUrl: string;
}

export async function fetchImage(
  src: string,
  cfg: OcrConfig,
  opts: { referer?: string; signal: AbortSignal },
): Promise<FetchedImage> {
  let url = checkImageUrl(src, cfg);
  const timeout = AbortSignal.timeout(cfg.fetchTimeoutMs);
  const signal = anySignal([opts.signal, timeout]);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(url, {
        dispatcher: agent,
        redirect: 'manual',
        signal,
        headers: {
          accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
          ...(opts.referer ? { referer: opts.referer } : {}),
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel();
        if (!loc) throw new OcrError('image_fetch_failed', 'redirect without location');
        url = checkImageUrl(new URL(loc, url).toString(), cfg);
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new OcrError('image_fetch_failed', `http ${res.status}`, res.status >= 500);
      }

      const declared = Number(res.headers.get('content-length') ?? '0');
      if (declared > cfg.maxImageBytes) {
        await res.body?.cancel();
        throw new OcrError('image_too_large', 'content-length over limit');
      }
      const contentType = res.headers.get('content-type');
      if (contentType && !/^image\//i.test(contentType)) {
        await res.body?.cancel();
        throw new OcrError('image_unsupported', `content-type ${contentType}`);
      }

      const chunks: Buffer[] = [];
      let total = 0;
      if (res.body) {
        for await (const chunk of res.body) {
          total += chunk.length;
          if (total > cfg.maxImageBytes) throw new OcrError('image_too_large', 'body over limit');
          chunks.push(Buffer.from(chunk));
        }
      }
      return { bytes: Buffer.concat(chunks), contentType, finalUrl: url.toString() };
    }
    throw new OcrError('image_fetch_failed', 'too many redirects');
  } catch (e) {
    if (e instanceof OcrError) throw e;
    if (timeout.aborted) throw new OcrError('image_fetch_timeout', 'image fetch timed out', true);
    if (opts.signal.aborted) throw new OcrError('request_timeout', 'request aborted');
    const code = (e as any)?.cause?.code ?? (e as any)?.code;
    if (code === 'E_BLOCKED_ADDRESS') throw new OcrError('image_host_not_allowed', 'resolved to private address');
    throw new OcrError('image_fetch_failed', `network error ${code ?? ''}`.trim(), true);
  }
}

/** Node 18 에는 AbortSignal.any 가 없으므로 직접 합친다 */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  const ctrl = new AbortController();
  for (const s of signals) {
    if (s.aborted) {
      ctrl.abort(s.reason);
      break;
    }
    s.addEventListener('abort', () => ctrl.abort(s.reason), { once: true });
  }
  return ctrl.signal;
}
