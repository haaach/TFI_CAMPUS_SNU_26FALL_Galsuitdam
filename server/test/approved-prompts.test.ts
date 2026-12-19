import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {approvedPrompts,parseApprovedPrompts} from '../src/summary/prompts.js';
import {createOpenAiProvider} from '../src/summary/openai.js';
import {summarizeWithEvidence} from '../src/summary/service.js';
import type {SummaryInput,SummaryField} from '../src/summary/contract.js';

const document=readFileSync(new URL('../../server/prompts/summary.md',import.meta.url),'utf8');
const blocks=[...document.matchAll(/^```text\r?\n([\s\S]*?)\r?\n```\r?$/gm)].map(match=>match[1]!);

it('사용자가 제공한 세 코드 블록을 공백·줄바꿈·문장부호까지 그대로 읽는다',()=>{
  expect(blocks).toHaveLength(3);
  expect(approvedPrompts).toEqual({summary:blocks[0],review:blocks[1],repair:blocks[2]});
  expect(Object.isFrozen(approvedPrompts)).toBe(true);
});

it('승인된 프롬프트 본문이 사용자 요청 없이 바뀌면 검증이 실패한다',()=>{
  // 플랫폼별 CRLF/LF만 정규화한다. 본문의 다른 글자나 공백은 정규화하지 않는다.
  expect(Object.values(approvedPrompts).map(text=>createHash('sha256').update(text.replace(/\r\n/g,'\n')).digest('hex'))).toEqual([
    '68bbebce7a18289ca27c47fd496f4cdd0e1bd3e4644d00a47ee278f09f2b0e40',
    '2b80f1eb0c2a7cf815d60a775e3766286482c46b923bd21b8a367f32db3ce1cb',
    '92a2b96505780b4eaaf84e8a51ff130e380f4ccc86978e02873e8ece07ec617d',
  ]);
});

it('문서의 단계가 빠지거나 잘못되면 다른 프롬프트로 대체하지 않는다',()=>{
  for(const invalid of ['',document.replace('## 2. 독립 근거 검토','## 2. 다른 단계'),document+'\n```text\n추가 지시\n```\n']){
    expect(()=>parseApprovedPrompts(invalid)).toThrow('approved_summary_prompt_document_invalid');
  }
});

it('임의 지시·공백 추가·본문 결합은 OpenAI 전송 전에 차단한다',async()=>{
  let calls=0;
  const provider=createOpenAiProvider({OPENAI_API_KEY:'test'},(async()=>{calls++;throw Error('must not send');}) as typeof fetch);
  for(const prompt of ['',approvedPrompts.summary+' ',approvedPrompts.summary+'\n임의 추가 지시',approvedPrompts.summary+'\n'+approvedPrompts.repair]){
    await expect(provider.generate(prompt,{},{},new AbortController().signal)).rejects.toMatchObject({code:'summary_unapproved_prompt'});
  }
  expect(calls).toBe(0);
});

it('실제 API 요청 본문도 요약·검토·보완·재검토 모두 문서 원문과 일치한다',async()=>{
  const input:SummaryInput={schemaVersion:'1',requestId:'prompt-test',context:{performanceId:'nol:1',pageUrl:'https://nol.yanolja.com/ticket/products/1'},
    materials:[{id:'html',status:'processed'}],evidence:[
      {id:'synopsis',materialId:'html',method:'html',quote:'시놉시스: 테베의 여왕 이야기'},
      {id:'cast',materialId:'html',method:'html',quote:'출연: 이오카스테 김하린'},
    ]};
  const field=(index:number,topic:SummaryField['topic']):SummaryField=>({category:'performance',service:null,session:null,topic,field:'support',
    summary:input.evidence[index]!.quote,limitation:null,status:'found',citations:[{evidenceId:input.evidence[index]!.id,quote:input.evidence[index]!.quote}]});
  const responses=[{fields:[field(0,'synopsis')]},{checks:{'candidate-0':'supported'}},{fields:[field(1,'cast')]},{checks:{'repair-0':'supported'}}];
  const sent:Array<{instructions:string;input:string}>=[];
  const provider=createOpenAiProvider({OPENAI_API_KEY:'test'},(async(_url,options)=>{
    sent.push(JSON.parse(options!.body as string));
    return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(responses.shift())}]}]}));
  }) as typeof fetch);
  const result=await summarizeWithEvidence(input,provider,new AbortController().signal);
  expect(result.fields).toHaveLength(2);
  expect(sent.map(request=>request.instructions)).toEqual([blocks[0],blocks[1],blocks[2],blocks[1]]);
  expect(JSON.parse(sent[0]!.input).evidence).toEqual(input.evidence);
  expect(JSON.parse(sent[2]!.input).missingCoverage).toEqual([{evidenceId:'cast',topic:'performance',serviceTopic:'cast'}]);
});
