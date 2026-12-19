import {it,expect} from 'vitest';
import {fieldReasons} from '../src/summary/validation.js';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {FakeOcrProvider} from './fakeProvider.js';
import type {SummaryField,SummaryInput} from '../src/summary/contract.js';
import {summarizeWithEvidence} from '../src/summary/service.js';
import {basicInformationRequirements,coverageRequirements,missingCoverage} from '../src/summary/coverage.js';
import {availabilityCandidates} from '../src/summary/availability.js';
import {basicInformationCandidates} from '../src/summary/basic-information.js';
const input=(quote:string)=>({schemaVersion:'1' as const,requestId:'r1',context:{performanceId:'nol:2',pageUrl:'https://nol.yanolja.com/ticket/products/2'},materials:[{id:'h',status:'processed' as const}],evidence:[{id:'e',materialId:'h',quote,method:'html' as const}]});
const field=(quote:string,topic:SummaryField['topic'],category:SummaryField['category']='sessions'):SummaryField=>({topic,category,service:null,session:null,field:'support',summary:quote,limitation:null,status:'found',citations:[{evidenceId:'e',quote}]});
it('시놉시스 OCR에서 같은 이미지의 완결된 첫 문장만 원문 일부로 보완한다',()=>{
 const base:SummaryInput={...input('안내'),materials:[{id:'img',status:'processed'}],evidence:[
  {id:'title',materialId:'img',method:'ocr',quote:'시놉시스',box:{x:100,y:0,width:100,height:20}},
  {id:'a',materialId:'img',method:'ocr',quote:'두 형제는 번갈아 나라를 다스리기로',box:{x:20,y:50,width:300,height:20}},
  {id:'b',materialId:'img',method:'ocr',quote:'약속하지만 결국 갈등이 시작된다. 다음 이야기',box:{x:20,y:80,width:300,height:20}}
 ]};
 const plot=basicInformationCandidates(base).find(f=>f.topic==='synopsis')!;
 expect(plot.summary).toBe('작품 소개 원문 일부: 두 형제는 번갈아 나라를 다스리기로 약속하지만 결국 갈등이 시작된다.');
 expect(plot.citations.map(c=>c.evidenceId)).toEqual(['a','b']);
 base.evidence[2]!.quote='약속하지만 결국 갈등이 시작된다';expect(basicInformationCandidates(base).some(f=>f.topic==='synopsis')).toBe(false);
});
it('출연 제목 오른쪽의 같은 이미지 이름만 묶고 명시된 제작진 역할·이름을 보존한다',()=>{
 const base:SummaryInput={...input('안내'),materials:[{id:'img',status:'processed'},{id:'other',status:'processed'}],evidence:[
  {id:'title',materialId:'img',method:'ocr',quote:'출연',box:{x:400,y:100,width:50,height:20}},
  {id:'actor1',materialId:'img',method:'ocr',quote:'김하늘',box:{x:510,y:100,width:60,height:20}},
  {id:'actor2',materialId:'img',method:'ocr',quote:'이민수',box:{x:620,y:100,width:60,height:20}},
  {id:'wrong-column',materialId:'img',method:'ocr',quote:'박연출',box:{x:150,y:100,width:60,height:20}},
  {id:'other-image',materialId:'other',method:'ocr',quote:'홍길동',box:{x:510,y:100,width:60,height:20}},
  {id:'staff',materialId:'img',method:'ocr',quote:'윤색·연출 서지혜',box:{x:50,y:80,width:150,height:20}}
 ]};
 const candidates=basicInformationCandidates(base);expect(candidates.map(f=>f.summary)).toContain('출연: 김하늘, 이민수');expect(candidates.map(f=>f.summary)).toContain('윤색·연출 서지혜');
 expect(candidates.flatMap(f=>f.citations.map(c=>c.evidenceId))).not.toEqual(expect.arrayContaining(['wrong-column','other-image']));
});
it('출연진이 이미 있어도 빠진 제작진을 같은 근거 검토를 거쳐 보완한다',async()=>{
 const base:SummaryInput={...input('안내'),materials:[{id:'img',status:'processed'}],evidence:[
  {id:'title',materialId:'img',method:'ocr',quote:'출연',box:{x:100,y:100,width:50,height:20}},
  {id:'a',materialId:'img',method:'ocr',quote:'김하늘',box:{x:200,y:100,width:60,height:20}},
  {id:'b',materialId:'img',method:'ocr',quote:'이민수',box:{x:300,y:100,width:60,height:20}},
  {id:'staff',materialId:'img',method:'ocr',quote:'윤색·연출 서지혜',box:{x:50,y:700,width:150,height:20}}
 ]};
 const actor=basicInformationCandidates(base).find(f=>f.summary.startsWith('출연:'))!;
 const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
  const p=payload as any;if(p.candidates)return {checks:Object.fromEntries(p.candidates.map((c:any)=>[c.candidateId,'supported']))};
  if(p.missingCoverage)return {fields:[]};if(p.evidence.length<base.evidence.length)return {fields:[]};return {fields:[actor]};
 }},new AbortController().signal);
 expect(result.fields.map(f=>f.summary)).toEqual(expect.arrayContaining(['출연: 김하늘, 이민수','윤색·연출 서지혜']));
});
it('제목과 본문이 분리된 작품 소개·제작진 정보를 원문 ID로 누락 점검한다',()=>{
 const base=input('시놉시스');base.evidence.push({id:'body',materialId:'h',method:'html',quote:'여왕이 두 아들의 갈등을 중재하는 이야기'}, {id:'cast-head',materialId:'h',method:'html',quote:'제작진'}, {id:'staff',materialId:'h',method:'html',quote:'연출: 김하늘'});
 const found=basicInformationRequirements(base);
 expect(found).toEqual(expect.arrayContaining([expect.objectContaining({evidenceId:'body',serviceTopic:'synopsis'}),expect.objectContaining({evidenceId:'staff',serviceTopic:'cast'})]));
 expect(coverageRequirements(base)).toEqual(expect.arrayContaining([expect.objectContaining({evidenceId:'staff',serviceTopic:'cast'})]));
 const other=structuredClone(base);other.evidence[1]!.materialId='other';expect(basicInformationRequirements(other).some(r=>r.serviceTopic==='synopsis')).toBe(false);
});
it('후보 32개가 찬 경우 누락된 작품 소개와 출연진을 먼저 보완하고 검토한다',async()=>{
 const base=input('가격: 30,000원');base.evidence.push({id:'plot',materialId:'h',method:'html',quote:'시놉시스: 서로 다른 두 사람이 만나는 이야기'}, {id:'crew',materialId:'h',method:'html',quote:'연출: 김하늘'});
 const price={...field('가격: 30,000원','pricing','performance'),field:'condition' as const};
 const synopsis={...field('시놉시스: 서로 다른 두 사람이 만나는 이야기','synopsis','performance'),citations:[{evidenceId:'plot',quote:base.evidence[1]!.quote}]};
 const cast={...field('연출: 김하늘','cast','performance'),citations:[{evidenceId:'crew',quote:base.evidence[2]!.quote}]};
 let repaired=false;
 const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
  const p=payload as any;if(p.candidates)return {checks:Object.fromEntries(p.candidates.map((c:any)=>[c.candidateId,'supported']))};
  if(p.missingCoverage){repaired=true;return {fields:[synopsis,cast]};}return {fields:Array.from({length:32},()=>price)};
 }},new AbortController().signal);
 expect(repaired).toBe(true);expect(result.fields.map(f=>f.topic)).toEqual(expect.arrayContaining(['synopsis','cast']));
});
it('OCR 제목 주변을 별도로 분석해 작품 소개·제작진을 독립 검토한다',async()=>{
 const base:SummaryInput={...input('가격: 30,000원'),materials:[{id:'h',status:'processed'},{id:'img',status:'processed'}],evidence:[
  {id:'price',materialId:'h',method:'html',quote:'가격: 30,000원'},
  {id:'t1',materialId:'img',method:'ocr',quote:'시놉시스',box:{x:0,y:0,width:100,height:20}},
  {id:'body',materialId:'img',method:'ocr',quote:'여왕이 두 아들의 갈등을 중재하는 이야기',box:{x:0,y:80,width:300,height:20}},
  {id:'t2',materialId:'img',method:'ocr',quote:'제작진',box:{x:0,y:1200,width:100,height:20}},
  {id:'crew',materialId:'img',method:'ocr',quote:'연출: 김하늘',box:{x:0,y:1280,width:100,height:20}}
 ]};let auxiliary=false,independent=false;
 const plot={...field('여왕이 두 아들의 갈등을 중재하는 이야기','synopsis','performance'),citations:[{evidenceId:'body',quote:base.evidence[2]!.quote}]};
 const cast={...field('연출: 김하늘','cast','performance'),citations:[{evidenceId:'crew',quote:base.evidence[4]!.quote}]};
 const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
  const p=payload as any;
  if(p.candidates){if(p.candidates.some((c:any)=>c.candidateId.startsWith('basic-')))independent=true;return {checks:Object.fromEntries(p.candidates.map((c:any)=>[c.candidateId,'supported']))};}
  if(p.missingCoverage)return {fields:[]};
  if(p.evidence.length<base.evidence.length){auxiliary=true;expect(p.evidence.some((e:any)=>e.id==='price')).toBe(false);return {fields:[plot,cast]};}
  return {fields:[]};
 }},new AbortController().signal);
 expect(auxiliary&&independent).toBe(true);expect(result.fields.map(f=>f.topic)).toEqual(expect.arrayContaining(['synopsis','cast']));
});
it('트리거 워닝 제목만으로 구체적인 경고가 있다고 표시하지 않는다',()=>{
 const quote='트리거 워닝 안내';const f={...field(quote,'content_warning','performance'),field:'notice' as const,summary:'트리거 워닝 안내 존재'};
 expect(fieldReasons(f,input(quote))).toContain('heading_only_evidence');
});
it('연령 미달 제한을 미성년자 전체 입장 불가로 확대하지 않는다',()=>{
 const quote='16세 이상 관람가. 관람 연령에 맞지 않거나 확인이 불가한 경우 보호자의 동반 여부와 관계없이 입장은 불가합니다.';
 const base={...field(quote,'admission','performance'),field:'notice' as const};
 expect(fieldReasons({...base,summary:'16세 이상 관람가. 미성년자 입장 불가'},input(quote))).toContain('unsupported_age_restriction');
 expect(fieldReasons({...base,summary:'16세 이상 관람가. 연령 미달 또는 확인 불가 시 입장 불가'},input(quote))).not.toContain('unsupported_age_restriction');
 const explicit='미성년자 입장 불가';expect(fieldReasons({...base,summary:explicit,citations:[{evidenceId:'e',quote:explicit}]},input(explicit))).not.toContain('unsupported_age_restriction');
});
it('신청 링크와 문의 번호가 최종 요약에 실제 포함될 때만 누락이 해소된다',()=>{
 const quote='접근성 지원 신청 https://example.org/app 및 문의 000-0000-0000';
 const requirements=coverageRequirements(input(quote));
 expect(requirements.map(r=>r.topic)).toContain('application_link');expect(requirements.map(r=>r.topic)).toContain('contact');
 const c={...field(quote,'contact','contact'),field:'contact' as const,summary:'접근성 문의'};
 expect(missingCoverage(requirements,[c]).map(r=>r.topic)).toEqual(expect.arrayContaining(['application_link','contact']));
 expect(missingCoverage(requirements,[{...c,summary:quote}]).map(r=>r.topic)).not.toEqual(expect.arrayContaining(['application_link','contact']));
});
it('전 회차와 관람일 기준 신청 마감이 요약에서 빠지면 확인된 정보로 승인하지 않는다',()=>{
 const quote='전 회차 공연장 내 안내보행 및 이동지원은 관람일 3일 전까지 사전 신청이 필요합니다.';
 const f={...field(quote,'guided_walk','mobility'),summary:'안내보행 및 이동지원 가능'};
 expect(fieldReasons(f,input(quote))).toEqual(expect.arrayContaining(['lost_session_scope','lost_application_deadline']));
 expect(fieldReasons({...f,summary:'전 회차 안내보행 및 이동지원 · 관람일 3일 전까지 사전 신청'},input(quote))).not.toEqual(expect.arrayContaining(['lost_session_scope','lost_application_deadline']));
});
it('조건 누락으로 탈락한 후보의 근거를 보완 호출에 전달하고 검토 후 복원한다',async()=>{
 const quote='전 회차 안내보행 지원';const bad={...field(quote,'guided_walk','mobility'),summary:'안내보행 지원'};
 const fixed={...bad,summary:'전 회차 안내보행 지원'};let count=0;
 const result=await summarizeWithEvidence(input(quote),{generate:async(_,payload)=>{
  count++;if(count===1)return {fields:[bad]};
  if(count===2){expect((payload as any).missingCoverage).toEqual(expect.arrayContaining([expect.objectContaining({evidenceId:'e',serviceTopic:'guided_walk'})]));return {fields:[fixed]};}
  return {checks:Object.fromEntries((payload as any).candidates.map((c:any)=>[c.candidateId,'supported']))};
 }},new AbortController().signal);
 expect(count).toBe(3);expect(result.fields.map(f=>f.summary)).toContain(fixed.summary);
});
it('점자·큰글씨·보행·터치투어·휠체어를 구분하고 복합 서비스 요약을 거부한다',()=>{
  for(const [topic,quote] of [['braille','점자 자료 제공'],['large_print','큰글씨 자료 제공'],['guided_walk','시각장애 관객 안내 보행 지원'],['wheelchair','휠체어석 3석 제공']] as const){
    expect(fieldReasons(field(quote,topic,topic==='guided_walk'||topic==='wheelchair'?'mobility':'sessions'),input(quote))).toEqual([]);
  }
  const quote='음성해설과 터치투어 제공';expect(fieldReasons(field(quote,'audio_description'),input(quote))).toContain('category_mismatch');
  expect(fieldReasons(field('휠체어석 3석 제공','guided_walk','mobility'),input('휠체어석 3석 제공'))).toContain('category_mismatch');
});
it('한 서비스가 통과해도 빠진 터치투어·이동지원은 개별 보완하고 검토한다',async()=>{
  const quote='무대모형 터치투어, 음성해설, 개방형 및 폐쇄형 한글자막해설, 한국수어통역, 이동지원 서비스 이용이 가능합니다.';
  const base=input(quote),audio={...field(quote,'audio_description'),service:'audio_description' as const,summary:'음성해설 이용 가능'};
  const missing=missingCoverage(coverageRequirements(base),[audio]);expect(missing.some(r=>r.serviceTopic==='touch_tour')).toBe(true);
  let calls=0;
  const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
    calls++;if(calls===1)return {fields:[audio]};expect((payload as any).candidates.some((c:any)=>c.field.topic==='touch_tour')).toBe(true);
    return {checks:Object.fromEntries((payload as any).candidates.map((c:any)=>[c.candidateId,'supported']))};
  }},new AbortController().signal);
  expect(calls).toBe(2);expect(result.fields.map(f=>f.topic)).toEqual(['audio_description','touch_tour','guided_walk']);
});
it('명확한 병렬 제공 문장도 LLM 검토가 거부하면 표시하지 않고 부정·조건·저신뢰 OCR은 자동 보완하지 않는다',async()=>{
  for(const quote of ['음성해설, 터치투어 이용이 불가합니다.','사전 신청자에 한해 음성해설, 터치투어 이용이 가능합니다.','11월 7일 음성해설, 터치투어 이용이 가능합니다.'])expect(availabilityCandidates(input(quote))).toEqual([]);
  const base=input('음성해설, 무대모형 터치투어 서비스 이용이 가능합니다.');
  expect(availabilityCandidates({...base,evidence:base.evidence.map(e=>({...e,needsReview:true}))})).toEqual([]);
  let calls=0;const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
    calls++;if(calls===1||calls===3)return {fields:[]};return {checks:Object.fromEntries((payload as any).candidates.map((c:any)=>[c.candidateId,'uncertain']))};
  }},new AbortController().signal);
  expect(result.fields).toEqual([]);expect(calls).toBe(4);
});
it('제목을 반복하지 않는 시놉시스·배역 본문을 키워드 부재만으로 거부하지 않는다',()=>{
  const quote='이오카스테 김하린';expect(fieldReasons(field(quote,'cast','performance'),input(quote))).toEqual([]);
  const synopsis='테베에 닥친 재앙 속에서 자신의 삶을 돌아보는 여왕의 이야기';expect(fieldReasons(field(synopsis,'synopsis','performance'),input(synopsis))).toEqual([]);
  const missing=coverageRequirements(input('시놉시스: 작품 이야기. 가격: 전석 30,000원. 출연: 배우 이름.'));
  expect(missing.filter(r=>r.topic==='performance').map(r=>r.serviceTopic)).toEqual(['synopsis','cast','pricing']);
});
it('필수 조건을 숨은 한계 문구로 옮겨 요약에서 누락시키면 거부한다',()=>{
  const quote='터치투어 사전 신청 필수';const f={...field(quote,'touch_tour'),summary:'터치투어 제공',limitation:'사전 신청 필수'};
  expect(fieldReasons(f,input(quote))).toContain('lost_required_application');
});
it('짧은 요약 문구가 같아도 서로 다른 서비스 결과를 중복으로 지우지 않는다',async()=>{
  const quote='음성해설, 터치투어 이용 가능';const fields=[field(quote,'audio_description'),field(quote,'touch_tour')].map(f=>({...f,summary:'이용 가능'}));let calls=0;
  const result=await summarizeWithEvidence(input(quote),{generate:async(_,payload)=>++calls===1?{fields}:{checks:Object.fromEntries((payload as any).candidates.map((c:any)=>[c.candidateId,'supported']))}},new AbortController().signal);
  expect(result.fields).toHaveLength(2);
});
it('추출된 공연정보가 최초 후보에서 빠져도 별도 누락 보완·의미 검토를 거쳐 제공한다',async()=>{
  const base=input('시놉시스: 여왕의 삶을 다룬 작품');base.evidence.push({id:'price',materialId:'h',method:'html',quote:'가격: 전석 30,000원'},{id:'cast',materialId:'h',method:'html',quote:'출연: 이오카스테 김하린'});
  let repaired=false,reviewed=false;
  const result=await summarizeWithEvidence(base,{generate:async(_,payload)=>{
    const data=payload as any;if(data.candidates){reviewed=true;return {checks:Object.fromEntries(data.candidates.map((c:any)=>[c.candidateId,'supported']))};}
    if(data.missingCoverage){repaired=true;expect(data.missingCoverage.filter((r:any)=>r.topic==='performance')).toHaveLength(3);
      return {fields:base.evidence.map((e,i)=>({...field(e.quote,['synopsis','pricing','cast'][i] as any,'performance'),citations:[{evidenceId:e.id,quote:e.quote}]}))};}
    return {fields:[]};
  }},new AbortController().signal);
  expect(repaired&&reviewed).toBe(true);expect(result.fields).toHaveLength(3);
});
it('우선예매 제공 사실 하나로 기간·대상·홈페이지 누락을 가리지 않는다',()=>{
  const quote='접근성 회차 장애인 우선예매는 9월 30일 14시부터 10월 4일 17시까지 별빛극단 홈페이지에서 진행합니다.';
  const incomplete={...field(quote,'application','application'),field:'application' as const,summary:'접근성 회차 장애인 우선예매 진행'};
  expect(missingCoverage(coverageRequirements(input(quote)),[incomplete]).some(r=>r.topic==='priority_booking')).toBe(true);
  expect(missingCoverage(coverageRequirements(input(quote)),[{...incomplete,summary:quote}]).some(r=>r.topic==='priority_booking')).toBe(false);
});
it('공연 가격·할인과 줄거리는 별도 카테고리이며 숫자·인용 검사는 유지한다',()=>{
  const quote='가격: 전석 30,000원 · 장애인 할인 50% · 증빙 지참';
  const f=field(quote,'pricing','performance');expect(fieldReasons(f,input(quote))).toEqual([]);
  expect(fieldReasons({...f,summary:quote.replace('50%','70%')},input(quote))).toContain('unsupported_number');
  expect(fieldReasons({...f,category:'sessions'},input(quote))).toContain('category_mismatch');
  expect(fieldReasons(field('전석 30,000원','pricing','performance'),input('전석 30,000원'))).toEqual([]);
});
it('동일 원문은 요청 ID를 새로 묶어 재사용하고 내용 변경 시 다시 검토한다',async()=>{
  let calls=0;const quote='점자 자료 제공';
  const app=await buildApp({cfg:loadOcrConfig(),provider:new FakeOcrProvider(),clientTokens:[],summaryProvider:{generate:async(_,data)=>{
    calls++;if(calls%2===1){const source=(data as any).evidence[0];return {fields:[{...field(source.quote,'braille'),citations:[{evidenceId:source.id,quote:source.quote}]}]};}
    return {checks:{'candidate-0':'supported'}};
  }}});
  try{
    const first=await app.inject({method:'POST',url:'/v1/summary',payload:input(quote)});expect(first.statusCode).toBe(200);expect(calls).toBe(2);
    const again=await app.inject({method:'POST',url:'/v1/summary',payload:{...input(quote),requestId:'new'}});expect(again.json()).toMatchObject({requestId:'new',cacheHit:true});expect(calls).toBe(2);
    const changed=await app.inject({method:'POST',url:'/v1/summary',payload:input('점자 자료 제공 · 사전 문의')});expect(changed.statusCode).toBe(200);expect(calls).toBe(4);
    const other=await app.inject({method:'POST',url:'/v1/summary',payload:{...input(quote),context:{...input(quote).context,performanceId:'nol:3'}}});expect(other.statusCode).toBe(200);expect(calls).toBe(6);
  }finally{await app.close();}
});
