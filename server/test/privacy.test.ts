import {it, expect} from 'vitest';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {FakeOcrProvider} from './fakeProvider.js';

it('개인정보처리방침은 인증 없이 HTML로 열리고 실제 사용 서비스와 문의처를 안내한다', async () => {
  const app = await buildApp({cfg: loadOcrConfig({}), provider: new FakeOcrProvider(), clientTokens: ['private-token']});
  try {
    const response = await app.inject({method: 'GET', url: '/privacy'});
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/html/);
    for (const text of ['Render', 'NAVER CLOVA OCR', 'OpenAI', '공식 지원 채널']) expect(response.body).toContain(text);
  } finally {
    await app.close();
  }
});
