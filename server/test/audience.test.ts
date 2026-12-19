import {it,expect} from 'vitest';
import {summarizeWithEvidence,validateField} from '../src/summary/service.js';
import type {SummaryField,SummaryInput} from '../src/summary/contract.js';
it('명확한 HTML 회차가 낮은 신뢰도 OCR 때문에 사라지지 않고 보충 검토에는 HTML만 전달된다',async()=>{
  const quote='접근성 회차는 6월 12일 14시입니다.';
  const input:SummaryInput={schemaVersion:'1',requestId:'r',context:{performanceId:'nol:other',pageUrl:'https://nol.yanolja.com/ticket/products/2'},materials:[{id:'h',status:'processed'},{id:'i',status:'processed'}],evidence:[{id:'h1',materialId:'h',quote,method:'html'},{id:'i1',materialId:'i',quote,method:'ocr',needsReview:true}]};
  const field:SummaryField={category:'sessions',service:null,session:null,field:'schedule',summary:quote,limitation:null,status:'found',citations:[{evidenceId:'h1',quote},{evidenceId:'i1',quote}]};let count=0;
  const result=await summarizeWithEvidence(input,{generate:async(_,data)=>{
    if(++count===1)return {fields:[field]};
    const payload=data as any;expect(payload.candidates[0].field.citations.map((c:any)=>c.evidenceId)).toEqual(['h1']);
    return {checks:{'candidate-0':'supported'}};
  }},new AbortController().signal);
  expect(result.fields[0]?.evidenceIds).toEqual(['h1']);
});
it('이동지원은 동행·인솔 방법을 담고 휠체어석 수만으로 채우지 않는다',()=>{
  const check=(quote:string)=>{
    const input:any={evidence:[{id:'e',materialId:'h',method:'html',quote}]};
    const field:SummaryField={category:'mobility',service:null,session:null,field:'support',summary:quote,status:'found',limitation:null,citations:[{evidenceId:'e',quote}]};
    return validateField(field,input);
  };
  expect(check('시각장애 관객은 역 출구에서 공연장까지 동행지원을 신청할 수 있습니다.')).toBe(true);
  expect(check('휠체어석 위치는 1층에 3석 있습니다.')).toBe(false);
});
