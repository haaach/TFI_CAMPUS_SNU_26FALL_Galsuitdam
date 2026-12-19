import { buildApp } from './app.js';
import { loadOcrConfig } from './config.js';
import { loadDotEnv } from './env.js';
import { createClovaProvider } from './ocr/providers/clova.js';
import {fileURLToPath} from 'node:url';
import {loadPublicMode} from './public-mode.js';
import {openQuota} from './durable-quota.js';

loadDotEnv();

const cfg = loadOcrConfig();
const clientTokens = (process.env.CLIENT_TOKENS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const publicMode=loadPublicMode(process.env);
const callLimit=(key:string)=>{const n=Number(process.env[key]);if(!Number.isInteger(n)||n<1||n>10000)throw Error(`${key} must be an integer from 1 to 10000`);return n;};
const quota=publicMode?openQuota(process.env.PUBLIC_QUOTA_DB||'',{ocr:callLimit('PUBLIC_OCR_CALL_LIMIT'),openai:callLimit('PUBLIC_OPENAI_CALL_LIMIT'),ocrHourly:callLimit('PUBLIC_OCR_HOURLY_CALL_LIMIT'),openaiHourly:callLimit('PUBLIC_OPENAI_HOURLY_CALL_LIMIT')}):undefined;
const app = await buildApp({ cfg, provider: createClovaProvider(), clientTokens, publicMode, quota, logger: true,analysisCache:{directory:fileURLToPath(new URL('../.runtime/analysis-cache/',import.meta.url))} });

if (clientTokens.length === 0) app.log.warn(publicMode?'공개 API는 인증 없이 실행됩니다. 요청 제한은 재시작 시 초기화되며 API 호출 한도는 별도로 저장됩니다.':'CLIENT_TOKENS 가 비어 있어 인증 없이 실행합니다 (개발 전용)');

await app.listen({ port: Number(process.env.PORT ?? 8787), host: publicMode?'0.0.0.0':'127.0.0.1' });
