import {topicIds,performanceTopics} from './services.js';
const categories=new Set(['mobility','contact','sessions','application','performance']);
const performanceIds=new Set(performanceTopics.map(t=>t.id));
// AI가 만든 위치나 원문을 사용하지 않고 기존 수집 근거에만 연결한다.
export function validateSummaryResponse(data,requestId,context,evidence,materials){
  if(data?.schemaVersion!=='1'||data.requestId!==requestId||data.performanceId!==context.performanceId||!['complete','partial'].includes(data.analysisStatus)||!Array.isArray(data.fields)||data.fields.length>32||!Number.isInteger(data.rejectedCount)||data.rejectedCount<0||!Array.isArray(data.checkedMaterialIds))throw Error('정리 응답 형식 오류');
  const byId=new Map(evidence.map(e=>[e.id,e])),processed=materials.filter(m=>m.status==='processed').map(m=>m.id);
  if(new Set(data.checkedMaterialIds).size!==processed.length||data.checkedMaterialIds.length!==processed.length||processed.some(id=>!data.checkedMaterialIds.includes(id)))throw Error('정리 범위 오류');
  const ids=new Set();
  for(const f of data.fields){
    if(f.topic!==undefined&&(!topicIds.has(f.topic)||performanceIds.has(f.topic)!==(f.category==='performance')))throw Error('정리 분류 오류');
    if(typeof f.id!=='string'||ids.has(f.id)||!categories.has(f.category)||!['found','conflict'].includes(f.status)||typeof f.summary!=='string'||!f.summary.trim()||f.summary.length>800||!(f.limitation===null||typeof f.limitation==='string'&&f.limitation.length<=300)||!Array.isArray(f.evidenceIds)||!f.evidenceIds.length||!Array.isArray(f.citations)||!f.citations.length||f.citations.length>16)throw Error('정리 필드 오류');
    if(f.evidenceIds.some(id=>!byId.has(id)||!f.citations.some(c=>c.evidenceId===id))||f.citations.some(c=>!f.evidenceIds.includes(c.evidenceId)||typeof c.quote!=='string'||!c.quote.trim()||!byId.get(c.evidenceId)?.quote.includes(c.quote)||byId.get(c.evidenceId).needsReview))throw Error('정리 근거 오류');
    const source=f.citations.map(c=>c.quote).join(' '),numbers=(source.match(/\d+/g)||[]).map(n=>String(Number(n)));
    if((`${f.summary} ${f.session||''} ${f.limitation||''}`.match(/\d+/g)||[]).some(n=>!numbers.includes(String(Number(n)))))throw Error('정리 숫자 오류');
    if(f.status==='conflict'&&new Set(f.evidenceIds.map(id=>byId.get(id).materialId)).size<2)throw Error('불일치 근거 오류');
    ids.add(f.id);
  }
  return data;
}
