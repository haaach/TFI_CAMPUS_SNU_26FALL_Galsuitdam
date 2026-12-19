import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// 프롬프트의 유일한 원본은 서버에 포함된 프롬프트 문서다. 본문을 수정하거나 지시를 덧붙이지 않는다.
const filename='server/prompts/summary.md';
const headings=['1. 요약 생성','2. 독립 근거 검토','3. 누락 보완'];

export function parseApprovedPrompts(document:string){
  const sections=[...document.matchAll(/^## ([^\r\n]+)\r?\n\r?\n```text\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/gm)];
  if(sections.length!==3||[...document.matchAll(/^```text[ \t]*\r?$/gm)].length!==3||
    sections.some((section,i)=>section[1]!==headings[i]||!section[2]?.trim())){
    throw new Error('approved_summary_prompt_document_invalid');
  }
  // 코드 블록 구분자만 제외한다. 본문의 줄바꿈·공백·문장부호는 그대로 보존한다.
  return Object.freeze({summary:sections[0]![2]!,review:sections[1]![2]!,repair:sections[2]![2]!});
}

function readApprovedDocument(){
  // tsx 원본 실행과 tsc의 dist/src/summary 실행 위치를 모두 지원한다.
  for(const relative of ['../../../','../../../../']){
    try{return readFileSync(new URL(relative+filename,import.meta.url),'utf8');}
    catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  }
  // 원본이 없으면 옛 프롬프트로 대체하지 않고 실행을 중단한다.
  throw new Error('approved_summary_prompt_document_missing');
}

export const approvedPrompts=parseApprovedPrompts(readApprovedDocument());
export const approvedPromptHash=createHash('sha256').update(JSON.stringify(approvedPrompts)).digest('hex');
export function isApprovedPrompt(instructions:string){
  return Object.values(approvedPrompts).includes(instructions);
}
