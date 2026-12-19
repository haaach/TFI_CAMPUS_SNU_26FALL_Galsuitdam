import {defineConfig} from 'vitest/config';

// 임시 브랜치 시험 폴더의 node:test 파일을 서버 Vitest 대상으로 수집하지 않는다.
export default defineConfig({test:{include:['test/**/*.test.ts']}});
