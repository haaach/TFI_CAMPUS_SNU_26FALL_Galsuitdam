// 위치 토큰뿐 아니라 원본 크기·좌표·자료 처리 상태도 검사한다.
export function validateOcrResponse(data,requestId,context,images){
  if(data?.schemaVersion!=='1'||data.requestId!==requestId||data.performanceId!==context.performanceId||!Array.isArray(data.materials)||!Array.isArray(data.evidence))throw Error('응답 형식 오류');
  const inputs=new Map(images.map(i=>[i.materialId,i]));
  const materials=new Map(data.materials.map(m=>[m.id,m]));
  if(materials.size!==images.length||data.materials.length!==images.length)throw Error('자료 응답 오류');
  for(const m of data.materials){
    const img=inputs.get(m.id);
    if(!img||m.kind!=='image'||!['processed','failed','blocked'].includes(m.status))throw Error('자료 응답 오류');
    if(m.status==='processed'&&(!m.image||m.image.src!==img.src||m.image.naturalWidth!==img.naturalWidth||m.image.naturalHeight!==img.naturalHeight))throw Error('원본 이미지 크기 불일치');
  }
  const ids=new Set();
  for(const e of data.evidence){
    const img=inputs.get(e.materialId),m=materials.get(e.materialId),b=e.box;
    if(!img||m?.status!=='processed'||typeof e.id!=='string'||ids.has(e.id)||e.method!=='ocr'||typeof e.quote!=='string'||!e.quote.trim()||e.locator?.kind!=='image'||e.locator.token!==img.locatorToken||e.locator.src!==img.src||!b||![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.x<0||b.y<0||b.width<=0||b.height<=0||b.x+b.width>img.naturalWidth||b.y+b.height>img.naturalHeight)throw Error('OCR 근거·좌표 확인 실패');
    ids.add(e.id);
  }
  return data;
}
