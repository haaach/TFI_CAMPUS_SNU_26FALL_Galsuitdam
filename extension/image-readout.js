// 안내 이미지(OCR) 근거는 공연 페이지의 정확한 줄 위치로 이동하지 않는다.
// 대신 '이미지 글 읽어 주기'를 누르면 이미지에서 읽은 글을 패널의 상태 알림으로 스크린리더에 전달한다. (12/1 회의 결정)
import {cleanDisplay} from './services.js';

export const isImageSource=e=>e?.method==='ocr';

// 버튼·화면 제목이 이미지 원문임을 알린다. 본문 앞의 반복 안내는 붙이지 않는다.
export function imageReadoutText(parts){
  const lines=(parts||[]).filter(isImageSource).map(e=>cleanDisplay(e.quote)).filter(Boolean);
  if(!lines.length)return '';
  const review=parts.some(e=>isImageSource(e)&&e.needsReview)?'\n숫자나 날짜 등 일부 글자는 잘못 읽었을 수 있으니 확인이 필요합니다.':'';
  return `${lines.join('\n')}${review}`;
}
