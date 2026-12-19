import {isApprovedPrompt} from './prompts.js';
export class SummaryError extends Error {constructor(public code:string){super(code);}}
export interface JsonProvider {readonly cacheIdentity?:string;generate(instructions:string,input:unknown,schema:Record<string,unknown>,signal:AbortSignal):Promise<unknown>}
export function createOpenAiProvider(env:NodeJS.ProcessEnv=process.env,fetcher:typeof fetch=fetch):JsonProvider{
  const model=env.OPENAI_MODEL?.trim()||'gpt-5.4-mini';
  return {cacheIdentity:'openai-responses:'+model,async generate(instructions,input,schema,signal){
    if(!isApprovedPrompt(instructions))throw new SummaryError('summary_unapproved_prompt');
    if(!env.OPENAI_API_KEY?.trim())throw new SummaryError('summary_not_configured');
    let response:Response;
    try{
      response=await fetcher('https://api.openai.com/v1/responses',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.OPENAI_API_KEY.trim()}`},
        body:JSON.stringify({model,store:false,instructions,
          input:JSON.stringify(input),max_output_tokens:8000,
          text:{format:{type:'json_schema',name:'accessibility_result',strict:true,schema}}}),signal
      });
    }catch{throw new SummaryError(signal.aborted?'summary_timeout':'summary_connection_failed');}
    // 공급자 응답 본문에는 원문이나 비밀 정보가 있을 수 있으므로 오류에 포함하지 않는다.
    if(!response.ok){
      let quota=false;
      if(response.status===429){
        try{const error=await response.json() as {error?:{code?:string}};quota=['insufficient_quota','billing_hard_limit_reached'].includes(error.error?.code||'');}catch{/* 응답 본문은 출력하지 않는다. */}
      }else await response.body?.cancel();
      throw new SummaryError(response.status===401||response.status===403?'summary_auth_failed':quota?'summary_quota_exceeded':response.status===429?'summary_rate_limited':response.status===404?'summary_model_unavailable':'summary_provider_error');
    }
    const raw=await response.text();if(raw.length>400000)throw new SummaryError('summary_invalid_response');
    try{
      const data=JSON.parse(raw);
      if(data.status!=='completed')throw Error();
      const content=data.output?.filter((o:any)=>o.type==='message').flatMap((o:any)=>o.content||[])||[];
      if(content.some((c:any)=>c.type==='refusal'))throw new SummaryError('summary_refused');
      const text=content.filter((c:any)=>c.type==='output_text').map((c:any)=>c.text).join('');
      return JSON.parse(text);
    }catch(e){if(e instanceof SummaryError)throw e;throw new SummaryError('summary_invalid_response');}
  }};
}
