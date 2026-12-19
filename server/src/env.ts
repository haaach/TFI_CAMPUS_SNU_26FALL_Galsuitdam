import { existsSync, readFileSync } from 'node:fs';

/** 간단한 .env 로더 (Node 18 호환, 의존성 없이). 이미 설정된 환경변수는 덮어쓰지 않는다 */
export function loadDotEnv(path = '.env') {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2];
  }
}
