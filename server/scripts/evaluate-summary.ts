export interface GoldenFact {id:string;categories:string[];fields?:string[];all:string[]}
export function evaluateSummary(fields:Array<{category:string;field:string;summary:string}>,facts:GoldenFact[]){
  const readable=(text:string)=>text.replace(/\s/g,'').replace(/([월화수목금토일])요일/g,'($1)');
  const results=facts.map(fact=>({id:fact.id,covered:fields.some(f=>fact.categories.includes(f.category)&&(!fact.fields||fact.fields.includes(f.field))&&fact.all.every(pattern=>new RegExp(pattern).test(readable(f.summary))))}));
  return {covered:results.filter(r=>r.covered).length,total:results.length,missing:results.filter(r=>!r.covered).map(r=>r.id),results,
    limitation:'해당 발췌에서 명시적으로 정의한 필수 사실 포함 여부 검사이며 전체 의미 정확도나 실제 페이지 수집 성공을 증명하지 않음'};
}
