# 개발 및 검증

Node.js 24 환경에서 저장소 루트를 기준으로 실행한다.

~~~sh
cd server
npm ci
npm run typecheck
npm run build
npm test
cd ../extension
npm test
~~~

## 로컬 확인

서버 폴더에서 .env.example을 .env로 복사하고 로컬에만 인증 정보를 설정한다. npm run dev로 서버를 시작한다. Chrome 142 이상에서 확장 프로그램 개발자 모드를 켜고 extension 폴더를 로드한다. NOL 공연 페이지에서 Ctrl+Shift+Y로 사이드패널을 연다. 실제 분석 시 공연 이미지가 CLOVA OCR로, 안내와 인식된 텍스트가 OpenAI로 전송되며 비용이 발생할 수 있다.

배포 시 server/prompts/summary.md도 포함한다. 배포처의 문의 채널과 실제 처리 방침을 확인하고 server/src/privacy.ts에 반영한다.

## 가상 사례와 외부 호출

server/bench/cases의 별빛극단은 가상 공연이다. 실제 이미지와 정답은 Git에서 제외한 server/bench/dataset에 같은 이름의 이미지와 .gt.txt 쌍으로 보관한다. 선택 사항인 .facts.json에는 확인할 문자열 배열을 작성한다. 실행 결과는 server/bench/results에만 저장한다.

서버 폴더에서 npm run check:summary -- --case=sample-sessions 또는 --case=sample-long으로 입력을 확인한다. OCR 점검에는 --product와 --image-url에 사용 권한이 있는 공연 번호와 이미지 URL을 직접 지정한다. --live는 실제 공급자를 호출한다.

## 화면 낭독과 키보드 검증

- Tab과 Shift+Tab으로 항목을 이동하며 포커스와 읽기 순서를 확인한다.
- NVDA와 VoiceOver에서 접근성 항목, 요약, 원문 이동과 복귀를 확인한다.
- 글자 확대와 고대비를 적용하고 선택한 우선순위가 다시 열어도 유지되는지 확인한다.
- 정보가 없는 경우와 분석 실패가 서로 다른 안내로 들리는지 확인한다.
