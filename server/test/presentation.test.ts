import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {type SummaryInput,type SummaryField,draftSchema} from '../src/summary/contract.js';
import {normalizePerformanceTopic,stripCitationMarkers,compactEnding,presentationReasons,summaryKey,deduplicateFields} from '../src/summary/presentation.js';
import {fieldReasons} from '../src/summary/validation.js';
import {summarizeWithEvidence} from '../src/summary/service.js';
import {approvedPrompts} from '../src/summary/prompts.js';
import {includeNoticeCandidates} from '../src/summary/notices.js';
const {quotes}=JSON.parse(readFileSync(new URL('../bench/cases/sample-notices.json',import.meta.url),'utf8')) as {quotes:string[]};
const input:SummaryInput={schemaVersion:'1',requestId:'notice-test',context:{performanceId:'nol:notice-test',pageUrl:'https://nol.yanolja.com/ticket/products/00009960'},materials:[{id:'h',status:'processed'}],evidence:quotes.map((quote,i)=>({id:'e'+i,materialId:'h',method:'html',quote}))};
const field=(summary:string,index:number,topic:SummaryField['topic']='synopsis'):SummaryField=>({category:'performance',topic,service:null,session:null,field:'notice',summary,limitation:null,status:'found',citations:[{evidenceId:'e'+index,quote:quotes[index]!}]});
it('요약 뒤의 실제 인용 ID 표기만 제거하고 근거에 없는 값이나 숫자는 그대로 둔다',()=>{
 const f=field('가격 50,000원 (e0)',0,'pricing');expect(stripCitationMarkers(f).summary).toBe('가격 50,000원');
 expect(stripCitationMarkers({...f,summary:'가격 50,000원 (e1)'}).summary).toBe('가격 50,000원 (e1)');
 expect(stripCitationMarkers({...f,summary:'1층 2열 (2명)'}).summary).toBe('1층 2열 (2명)');
 expect(stripCitationMarkers({...f,summary:'1층 (e0, e1)',citations:[...f.citations,{evidenceId:'e1',quote:'x'}]}).summary).toBe('1층');
 expect(stripCitationMarkers({...f,summary:'가격 50,000원 (e0).'}).summary).toBe('가격 50,000원.');
});
it('짧은 단일 문장의 서술 종결을 줄이되 조건과 부정은 보존한다',()=>{
 expect(compactEnding(field('별빛역에서 극장까지 안내보행을 운영합니다.',0)).summary).toBe('별빛역에서 극장까지 안내보행을 운영');
 expect(compactEnding(field('전 회차 안내견 동반이 가능합니다.',0)).summary).toBe('전 회차 안내견 동반이 가능');
 expect(compactEnding(field('신청하지 않으면 이용할 수 없습니다.',0)).summary).toBe('신청하지 않으면 이용할 수 없습니다.');
 expect(compactEnding(field('안내가 있습니다. 사전 신청이 필요합니다.',0)).summary).toBe('안내가 있습니다. 사전 신청이 필요합니다.');
});
it('사용자가 제시한 11개 관람 안내를 시놉시스로 통과시키지 않는다',()=>{
 for(const [i,quote] of quotes.entries()){
  expect(fieldReasons(field(quote,i),input),quote).toContain('category_mismatch');
  expect(normalizePerformanceTopic(field(quote,i)).topic).not.toBe('synopsis');
 }
});
it('민감한 소재가 등장한다는 이유만으로 실제 줄거리를 주의사항으로 바꾸지 않는다',()=>{
 for(const summary of ['총성을 들은 주인공이 진실을 추적하는 이야기','자살한 왕의 비밀을 찾아가는 여왕의 여정','포그라는 이름의 탐정 이야기','마틸다']){
  expect(normalizePerformanceTopic(field(summary,0)).topic).toBe('synopsis');
  expect(presentationReasons(field(summary,0))).toEqual([]);
 }
});
it('긴 복사문·문장형을 거부하되 짧은 숫자·부정·가능성·고유명사는 보존한다',()=>{
 for(const summary of [quotes[0]!,'가'.repeat(181),'첫 안내\n두 번째 안내'])expect(presentationReasons(field(summary,0))).toContain('summary_not_compact');
 for(const summary of ['기기 소음 발생 가능','1층 12열 11-12번 · 시야 차이 가능 · 극 이해에 영향 없음','음성해설 미제공','출연: 가상배우라'])expect(presentationReasons(field(summary,0))).toEqual([]);
 expect((draftSchema as any).properties.fields.items.anyOf[0].properties.summary.pattern).toBe('^[^\\r\\n]{0,179}[^\\r\\n다.!?,;:·，。！？]$');
});
it('길이 상한에 닿은 시놉시스와 같은 근거의 출연진 부분 목록을 처리한다',()=>{
 expect(presentationReasons(field('가'.repeat(180),0,'synopsis'))).toContain('summary_not_compact');
 const all={...field('출연: 가상배우가, 가상배우나, 가상배우다',0,'cast'),citations:[{evidenceId:'a',quote:'가상배우가'},{evidenceId:'b',quote:'가상배우나'},{evidenceId:'c',quote:'가상배우다'}]};
 const partial={...all,summary:'출연 배우: 가상배우가, 가상배우나',citations:all.citations.slice(0,2)};
 expect(deduplicateFields([all,partial])).toEqual([all]);
 expect(deduplicateFields([partial,all])).toEqual([all]);
 expect(deduplicateFields([all,{...partial,citations:[{evidenceId:'different',quote:'가상배우가'}]}])).toHaveLength(2);
});
it('가능성의 동의 표기만 중복으로 세며 다른 회차·부정·숫자는 합치지 않는다',()=>{
 const base=field('접근성 회차 기기 소음이 발생할 수 있음',7,'stage_effects');
 expect(summaryKey(base)).toBe(summaryKey({...base,summary:'접근성 회차 기기 소음 발생 가능'}));
 for(const summary of ['일반 회차 기기 소음 발생 가능','접근성 회차 기기 소음 발생 없음','12월 9일 기기 소음 발생 가능'])expect(summaryKey({...base,summary})).not.toBe(summaryKey(base));
 const occlusion=field('접근성 회차 수어통역사 위치에 따라 일부 대도구 또는 소품 가림 가능 · 극 이해에 영향 없음',9,'seat_view');
 expect(summaryKey(occlusion)).toBe(summaryKey({...occlusion,summary:'접근성 회차 수어통역사 위치에 따라 일부 대도구 또는 소품이 가릴 수 있으나 극 이해에는 영향 없음'}));
});
it('같은 원문의 축약 중복은 구체적인 통과 항목을 남기며 다른 사실·범위는 유지한다',()=>{
 const a=field('유혈 묘사 장면에서 객석 앞쪽에 소량의 액체가 튈 수 있음',2,'stage_effects'),b=field('유혈 묘사 장면에서 액체 튐 가능',2,'stage_effects');
 expect(deduplicateFields([a,b])).toEqual([a]);expect(deduplicateFields([b,a])).toEqual([a]);
 const other={...b,citations:[{evidenceId:'different',quote:quotes[2]!}]};expect(deduplicateFields([a,other])).toHaveLength(2);
 const foreground={...b,summary:'유혈 묘사 장면에서 객석 뒤쪽에 액체 튐 가능'};
 // 다른 위치를 가진 후보를 합치지 않는다.
 expect(deduplicateFields([a,foreground])).toHaveLength(2);
});
it('좌석 번호·접근성 회차·극 이해 영향 조건을 축약 과정에서 버리지 않는다',()=>{
 expect(fieldReasons(field('일부 좌석 시야 차이 가능 · 극 이해에 영향 없음',6,'seat_view'),input)).toContain('lost_notice_scope');
 expect(fieldReasons(field('1층 12열 11-12번 좌석 시야 차이 가능',6,'seat_view'),input)).toContain('lost_impact_condition');
 expect(fieldReasons(field('기기 소음 발생 가능',7,'stage_effects'),input)).toContain('lost_notice_scope');
});
it('명확한 오분류를 고친 후보도 독립 검토를 거치며 탈락 문장은 승인 보완으로 다시 정리한다',async()=>{
 const base:SummaryInput={...input,evidence:[input.evidence[7]!]};const prompts:string[]=[];
 const compact=field('접근성 회차 음성해설 수신기 사용으로 기기 소음 발생 가능',7,'stage_effects');
 const result=await summarizeWithEvidence(base,{generate:async(prompt,data)=>{
  prompts.push(prompt);const payload=data as any;
  if(payload.candidates){expect(payload.candidates[0].field.topic).toBe('stage_effects');return {checks:Object.fromEntries(payload.candidates.map((c:any)=>[c.candidateId,'supported']))};}
  if(payload.missingCoverage)return {fields:[compact,{...compact,summary:'접근성 회차 음성해설 수신기 사용으로 기기 소음이 발생할 수 있음'}]};
  return {fields:[field(quotes[7]!,7)]};
 }},new AbortController().signal);
 expect(prompts).toEqual([approvedPrompts.summary,approvedPrompts.repair,approvedPrompts.review]);
 expect(result.fields).toHaveLength(1);expect(result.fields[0]!.topic).toBe('stage_effects');expect(result.fields[0]!.summary).toBe(compact.summary);
});
it('명시된 연무·소품 가림 문형은 조건을 보존한 후보만 보완한다',()=>{
 const seeds=includeNoticeCandidates([],input);
 expect(seeds).toHaveLength(2);
 expect(seeds.find(f=>f.topic==='seat_view')!.summary).toContain('접근성 회차');
 expect(seeds.find(f=>f.topic==='seat_view')!.summary).toContain('극 이해에 영향 없음');
 expect(seeds.find(f=>f.topic==='stage_effects')!.summary).toContain('호흡기 민감 관객 유의');
 for(const f of seeds){expect(fieldReasons(f,input)).toEqual([]);expect(presentationReasons(f)).toEqual([]);}
 expect(includeNoticeCandidates([],{...input,evidence:input.evidence.map(e=>({...e,needsReview:true}))})).toHaveLength(0);
});
it('코드가 보완한 후보도 독립 검토가 거부하면 표시하지 않는다',async()=>{
 const base={...input,evidence:[input.evidence[9]!]};
 const result=await summarizeWithEvidence(base,{generate:async(_,data)=>{const payload=data as any;return payload.candidates?{checks:Object.fromEntries(payload.candidates.map((c:any)=>[c.candidateId,'unsupported']))}:{fields:[]};}},new AbortController().signal);
 expect(result.fields).toHaveLength(0);
});
