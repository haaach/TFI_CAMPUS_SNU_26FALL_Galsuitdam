import {it,expect} from 'vitest';
import {Field,categoryTopics} from '../src/summary/contract.js';
import {fieldReasons} from '../src/summary/validation.js';
it('새 맞춤 항목은 원문 인용과 기존 검사를 거쳐야 한다',()=>{
 const samples={color_glasses:'색약 보조 안경 제공',high_contrast:'고대비 안내 자료 제공',text_resize:'글자 크기 조절 지원',light_warning:'강한 빛 사용',olfactory_material:'후각 자료 제공',relaxed_performance:'편안한 공연 운영',sensory_map_bright:'감각지도(밝은) 제공',sensory_map_dark:'감각지도(어두운) 제공'};
 for(const [topic,quote] of Object.entries(samples)){
  expect(categoryTopics.sessions).toContain(topic);
  const field=Field.parse({category:'sessions',topic,service:topic,session:null,field:'notice',summary:quote,limitation:null,status:'found',citations:[{evidenceId:'e',quote}]});
  const input={schemaVersion:'1' as const,requestId:'r',context:{performanceId:'nol:1',pageUrl:'https://nol.yanolja.com/ticket/products/1'},materials:[{id:'h',status:'processed' as const}],evidence:[{id:'e',materialId:'h',method:'html' as const,quote}]};
  expect(fieldReasons(field,input),topic).toEqual([]);
  expect(fieldReasons({...field,citations:[{evidenceId:'missing',quote}]},input)).not.toEqual([]);
 }
});
