import {describe,it,expect,vi} from 'vitest';
import {fileURLToPath} from 'node:url';
import {validateField,summarizeWithEvidence} from '../src/summary/service.js';
import {createReviewSchema,type SummaryInput,type SummaryField} from '../src/summary/contract.js';
import {createOpenAiProvider,type JsonProvider} from '../src/summary/openai.js';
import {buildApp} from '../src/app.js';
import {loadOcrConfig} from '../src/config.js';
import {FakeOcrProvider} from './fakeProvider.js';
import {approvedPrompts} from '../src/summary/prompts.js';
import {coverageRequirements} from '../src/summary/coverage.js';
const quote='음성해설 수신기 사용 시 기기 소음이 발생할 수 있습니다. 사전 신청 필수, 인원 제한 20명.';
const input:SummaryInput={schemaVersion:'1',requestId:'r',context:{performanceId:'nol:1',pageUrl:'https://nol.yanolja.com/ticket/products/1'},materials:[{id:'h',status:'processed'}],evidence:[{id:'e',materialId:'h',method:'html',quote}]};
const field:SummaryField={category:'sessions',service:'audio_description',session:null,field:'notice',summary:'음성해설 수신기 사용 시 기기 소음이 발생할 수 있습니다. 사전 신청 필수이며 인원은 20명으로 제한됩니다.',limitation:null,status:'found',citations:[{evidenceId:'e',quote}]};
const clone=<T>(a:T):T=>structuredClone(a);
it('추가 누락 보완이 지연돼도 이미 독립 검토를 통과한 정보는 부분 결과로 반환한다',async()=>{
 vi.useFakeTimers();
 try{
  const request=clone(input);request.evidence[0]!.quote='점자 자료 제공. 음성해설 이용 가능';
  const braille:SummaryField={category:'sessions',topic:'braille',service:'braille',session:null,field:'support',summary:'점자 자료 제공',limitation:null,status:'found',citations:[{evidenceId:'e',quote:'점자 자료 제공'}]};
  let repairAborted=false;
  const pending=summarizeWithEvidence(request,{generate:async(_,payload,_schema,signal)=>{
   const p=payload as any;if(p.candidates)return {checks:Object.fromEntries(p.candidates.map((c:any)=>[c.candidateId,'supported']))};
   if(p.missingCoverage)return new Promise((_,reject)=>signal.addEventListener('abort',()=>{repairAborted=true;reject(Error('aborted'));},{once:true}));
   return {fields:[braille]};
  }},new AbortController().signal);
  await vi.advanceTimersByTimeAsync(15001);
  const result=await pending;expect(repairAborted).toBe(true);expect(result.analysisStatus).toBe('partial');expect(result.fields.map(f=>f.summary)).toEqual(['점자 자료 제공']);
 }finally{vi.useRealTimers();}
});
it('코드 검사에서 탈락한 후보는 독립 검토 요청에 넣지 않는다',async()=>{
 const request=clone(input);request.evidence[0]!.quote='점자 자료 제공';
 const valid:SummaryField={category:'sessions',topic:'braille',service:'braille',session:null,field:'support',summary:'점자 자료 제공',limitation:null,status:'found',citations:[{evidenceId:'e',quote:'점자 자료 제공'}]};
 let reviewed:string[]=[];
 const result=await summarizeWithEvidence(request,{generate:async(_,payload)=>{
  const p=payload as any;if(p.candidates){reviewed=p.candidates.map((c:any)=>c.candidateId);return {checks:Object.fromEntries(reviewed.map(id=>[id,'supported']))};}
  if(p.missingCoverage)return {fields:[]};return {fields:[{...valid,summary:'점자 자료 999개 제공'},valid]};
 }},new AbortController().signal);
 expect(reviewed).toEqual(['candidate-1']);expect(result.fields.map(f=>f.summary)).toEqual(['점자 자료 제공']);
});
it('첫 후보 32개가 모두 탈락해도 최종 여유 칸으로 승인 보완·독립 검토를 실행한다',async()=>{
 const request=clone(input);request.evidence[0]!.quote='점자 자료 제공. 16세 이상 관람가';
 const base={...field,topic:'braille' as const,service:'braille' as const,field:'support' as const,citations:[{evidenceId:'e',quote:request.evidence[0]!.quote}]};
 const good=[{...base,summary:'점자 자료 제공',citations:[{evidenceId:'e',quote:'점자 자료 제공'}]},
  {...base,category:'performance' as const,topic:'age' as const,service:null,field:'condition' as const,summary:'16세 이상 관람가',citations:[{evidenceId:'e',quote:'16세 이상 관람가'}]}];
 const prompts:string[]=[];
 const result=await summarizeWithEvidence(request,{generate:async(prompt,value)=>{prompts.push(prompt);const data=value as any;
  if(data.candidates)return {checks:Object.fromEntries(data.candidates.map((c:any)=>[c.candidateId,'supported']))};
  return data.missingCoverage?{fields:good}:{fields:Array.from({length:32},(_,i)=>({...base,summary:`없는 정보 999${i}`}))};
 }},new AbortController().signal);
 expect(prompts).toEqual([approvedPrompts.summary,approvedPrompts.repair,approvedPrompts.review]);
 expect(result.fields.map(f=>f.summary)).toEqual(['점자 자료 제공','16세 이상 관람가']);expect(result.rejectedCount).toBe(32);expect(result.fields.every(f=>!f.summary.includes('999'))).toBe(true);
});
it('보완 도중 전체 요청이 시간 초과되면 빈 성공 응답이 아니라 시간 초과를 전달한다',async()=>{
 const controller=new AbortController();let calls=0;
 const invalid={...field,topic:'audio_description' as const,summary:'없는 정보 999'};
 await expect(summarizeWithEvidence(input,{generate:async()=>{
  calls++;if(calls===1)return {fields:[invalid]};controller.abort();throw Error('aborted');
 }},controller.signal)).rejects.toMatchObject({code:'summary_timeout'});
 expect(calls).toBe(2);
});
it('실제 인용 ID가 요약 뒤에 붙어도 제거한 뒤 숫자 검사와 독립 검토를 수행한다',async()=>{
 const request=clone(input);request.evidence[0]!.id='e0';
 const candidate={...field,topic:'audio_description' as const,summary:'음성해설 기기 소음 발생 가능 · 사전 신청 필수 · 20명 제한 (e0)',citations:[{evidenceId:'e0',quote}]};
 let reviewed=false;
 const result=await summarizeWithEvidence(request,{generate:async(_,payload)=>{
  const value=payload as any;if(!value.candidates&&!value.missingCoverage)return {fields:[candidate]};
  if(value.missingCoverage)return {fields:[]};reviewed=true;
  expect(value.candidates[0].field.summary).not.toContain('(e0)');
  return {checks:Object.fromEntries(value.candidates.map((c:any)=>[c.candidateId,'supported']))};
 }},new AbortController().signal);
 expect(reviewed).toBe(true);expect(result.fields[0]?.summary).toContain('20명');expect(result.fields[0]?.summary).not.toContain('(e0)');
});
it('확인 필요 OCR만으로는 필수 사실 보완을 강요하지 않는다',()=>{
 const request=clone(input);request.evidence[0]!.quote='접근성 회차 11월 7일 15시 · 문의 전화 0000-1111';request.evidence[0]!.needsReview=true;
 expect(coverageRequirements(request)).toEqual([]);
});
it('시놉시스 같은 제목만 인용해 내용을 요약했다고 표시하지 않는다',()=>{
 const request=clone(input);request.evidence[0]!.quote='시놉시스';
 expect(validateField({...field,category:'performance',topic:'synopsis',service:null,summary:'작품의 인물과 줄거리 설명 포함',citations:[{evidenceId:'e',quote:'시놉시스'}]},request)).toBe(false);
 expect(coverageRequirements(request)).toEqual([]);
});
function provider(fields:SummaryField[],checks?:Record<string,string>):JsonProvider{
  let calls=0;return {generate:async()=>++calls===1?{fields}:{checks:checks??Object.fromEntries(fields.map((_,index)=>[`candidate-${index}`,'supported']))}};
}
describe('근거 검증',()=>{
  it('실제 인용과 조건을 보존한 후보만 허용한다',()=>expect(validateField(field,input)).toBe(true));
  it('가짜 인용·숫자·단정·조건 누락·동일 자료 불일치를 거부한다',()=>{
    const alterations=[(f:SummaryField)=>f.citations[0]!.evidenceId='wrong',(f:SummaryField)=>f.citations[0]!.quote='없는 원문',
      (f:SummaryField)=>f.summary+=' 마감은 2027년입니다.',(f:SummaryField)=>f.summary=f.summary.replace('발생할 수 있습니다','발생합니다'),
      (f:SummaryField)=>f.summary='소음이 발생할 수 있습니다.',(f:SummaryField)=>f.status='conflict'];
    for(const alter of alterations){const f=clone(field);alter(f);expect(validateField(f,input)).toBe(false);}
  });
  it('확인 필요 OCR 근거는 확인된 요약에 쓰지 않는다',()=>{const i=clone(input);i.evidence[0]!.needsReview=true;expect(validateField(field,i)).toBe(false);});
  it('인용 부분에서 가능성·필수 조건을 잘라내도 원래 근거의 조건을 검사한다',()=>{
    const f=clone(field);f.citations=[{evidenceId:'e',quote:'기기 소음이 발생'}];f.summary='기기 소음이 발생합니다.';
    expect(validateField(f,input)).toBe(false);
  });
  it('출처의 07을 7로 정규화할 수 있으나 없는 연도는 추가하지 못한다',()=>{
    const i=clone(input);i.evidence[0]!.quote='접근성 회차 11.07.';
    const f={...field,summary:'접근성 회차는 11월 7일입니다.',citations:[{evidenceId:'e',quote:i.evidence[0]!.quote}]};
    expect(validateField(f,i)).toBe(true);expect(validateField({...f,summary:'2026년 '+f.summary},i)).toBe(false);
  });
  it('실측에서 발견한 일반 교통의 이동지원 분류와 문의 전화의 신청 분류를 거부한다',()=>{
    const i=clone(input);i.evidence[0]!.quote='별빛예시극장 인근 별빛입구 버스를 이용해 주세요.';
    const bus:SummaryField={...field,category:'mobility',field:'support',summary:'공연장으로 갈 때 별빛입구 버스를 이용할 수 있습니다.',citations:[{evidenceId:'e',quote:i.evidence[0]!.quote}]};
    expect(validateField(bus,i)).toBe(false);
    i.evidence[0]!.quote='별빛극단 일반 문의처 0000-1111';
    const phone:SummaryField={...field,category:'application',field:'contact',summary:'별빛극단 일반 문의처는 0000-1111입니다.',citations:[{evidenceId:'e',quote:i.evidence[0]!.quote}]};
    expect(validateField(phone,i)).toBe(false);
    expect(validateField({...phone,field:'application'},i)).toBe(false);
    expect(validateField({...phone,category:'contact'},i)).toBe(true);
  });
  it('별도 검토에서 불확실하면 제외하며 검토 누락은 전체 정리 실패다',async()=>{
    const result=await summarizeWithEvidence(input,provider([field],{'candidate-0':'uncertain'}),new AbortController().signal);
    expect(result.fields).toEqual([]);expect(result.analysisStatus).toBe('partial');expect(result.rejectedCount).toBe(1);
    await expect(summarizeWithEvidence(input,provider([field],{}),new AbortController().signal)).rejects.toMatchObject({code:'summary_review_incomplete'});
  });
  it('후보 ID를 입력과 엄격한 스키마에 명시하고 검토 순서에 의존하지 않는다',async()=>{
    const second={...field,summary:field.summary+' 자세한 내용은 원문을 확인해 주세요.'};
    let calls=0;
    const p:JsonProvider={generate:async(instructions,data,schema)=>{
      if(++calls===1)return {fields:[field,second]};
      const payload=data as {candidates:Array<{candidateId:string}>};
      expect(payload.candidates.map(c=>c.candidateId)).toEqual(['candidate-0','candidate-1']);
      expect(schema).toEqual(createReviewSchema(['candidate-0','candidate-1']));
      const checks=(schema.properties as any).checks;
      expect(checks.required).toEqual(['candidate-0','candidate-1']);expect(checks.additionalProperties).toBe(false);
      return {checks:{'candidate-1':'unsupported','candidate-0':'supported'}};
    }};
    const result=await summarizeWithEvidence(input,p,new AbortController().signal);
    expect(result.fields.map(f=>f.summary)).toEqual([field.summary]);expect(result.rejectedCount).toBe(1);
  });
  it('1부터 추정한 ID·알 수 없는 ID·옛 배열 응답은 확인된 요약으로 사용하지 않는다',async()=>{
    const invalidChecks:Record<string,string>[]=[{'candidate-1':'supported'},{'candidate-0':'supported',extra:'supported'}];
    for(const checks of invalidChecks){
      await expect(summarizeWithEvidence(input,provider([field],checks),new AbortController().signal)).rejects.toMatchObject({code:'summary_review_incomplete'});
    }
    let calls=0;
    await expect(summarizeWithEvidence(input,{generate:async()=>++calls===1?{fields:[field]}:{checks:[{index:1,verdict:'supported'}]}},new AbortController().signal)).rejects.toMatchObject({code:'summary_review_invalid'});
  });
  it('코드·AI 검토를 통과하면 프로그램이 근거 ID와 필드 ID를 연결한다',async()=>{
    const result=await summarizeWithEvidence(input,provider([field]),new AbortController().signal);
    expect(result.fields[0]).toMatchObject({id:'field-1',evidenceIds:['e'],summary:field.summary});
  });
});
describe('OpenAI 전송',()=>{
  it('잔액 부족과 일시적인 요청 제한을 구분한다',async()=>{
    for(const [code,expected] of [['insufficient_quota','summary_quota_exceeded'],['rate_limit_exceeded','summary_rate_limited']]){
      const p=createOpenAiProvider({OPENAI_API_KEY:'test'},(async()=>new Response(JSON.stringify({error:{code}}),{status:429})) as typeof fetch);
      await expect(p.generate(approvedPrompts.summary,{},{},new AbortController().signal)).rejects.toMatchObject({code:expected});
    }
  });
  it('구조화 출력·저장 끄기를 요청하고 키와 공급자 오류 본문을 노출하지 않는다',async()=>{
    let sent:any;
    const fetcher=(async(url:any,options:any)=>{sent=JSON.parse(options.body);return new Response('secret upstream error',{status:401});}) as typeof fetch;
    const p=createOpenAiProvider({OPENAI_API_KEY:'test-secret'},fetcher);
    await expect(p.generate(approvedPrompts.summary,{evidence:[]},{type:'object'},new AbortController().signal)).rejects.toMatchObject({message:'summary_auth_failed'});
    expect(sent.store).toBe(false);expect(sent.text.format.strict).toBe(true);expect(sent.input).not.toContain('test-secret');
  });
  it('거부와 잘린 응답을 성공으로 처리하지 않는다',async()=>{
    for(const body of [{status:'incomplete',output:[]},{status:'completed',output:[{type:'message',content:[{type:'refusal'}]}]}]){
      const p=createOpenAiProvider({OPENAI_API_KEY:'test'},(async()=>new Response(JSON.stringify(body))) as typeof fetch);
      await expect(p.generate(approvedPrompts.summary,{}, {},new AbortController().signal)).rejects.toBeDefined();
    }
  });
});
it('실제 HTTP 경로에서 정리·검토를 연결하고 중복 ID·미처리 자료를 거부한다',async()=>{
  const app=await buildApp({cfg:loadOcrConfig(),provider:new FakeOcrProvider(),summaryProvider:{generate:async(_,data)=>{
    const payload=data as any;
    return payload.candidates?{checks:Object.fromEntries(payload.candidates.map((c:any)=>[c.candidateId,'supported']))}:{fields:[{...field,citations:[{evidenceId:payload.evidence[0].id,quote}]}]};
  }},clientTokens:['token']});
  try{
    expect((await app.inject({method:'POST',url:'/v1/summary',payload:input})).statusCode).toBe(401);
    const request=(payload:any)=>app.inject({method:'POST',url:'/v1/summary',headers:{authorization:'Bearer token'},payload});
    const r=await request(input);expect(r.statusCode).toBe(200);expect(r.json().fields[0].summary).toBe(field.summary);
    const validatorPath=fileURLToPath(new URL('../../extension/summary-response.js',import.meta.url));
    const cardsPath=fileURLToPath(new URL('../../extension/summary.js',import.meta.url));
    const {validateSummaryResponse}=await import(validatorPath),{buildCards}=await import(cardsPath);
    const validated=validateSummaryResponse(r.json(),input.requestId,input.context,input.evidence,input.materials);
    const card=buildCards(input.evidence,input.materials,validated)[2];
    expect(card.summaryItems[0].summary).toBe(field.summary);expect(card.items[0].quote).toBe(quote);
    const bad=clone(input);bad.evidence.push(clone(bad.evidence[0]!));expect((await request(bad)).statusCode).toBe(400);
    const failed=clone(input);failed.materials[0]!.status='failed';expect((await request(failed)).statusCode).toBe(400);
  }finally{await app.close();}
});
