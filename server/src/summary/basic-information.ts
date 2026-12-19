import type {SummaryField,SummaryInput} from './contract.js';

// 원문에서 확인되는 소개 문장과 역할·이름만 후보로 만든다. 독립 검토는 필수다.
export function basicInformationCandidates(input:SummaryInput):SummaryField[]{
 const result:SummaryField[]=[];
 const make=(summary:string,citations:SummaryField['citations']):SummaryField=>({category:'performance',topic:'cast',service:null,session:null,field:'support',summary,limitation:null,status:'found',citations});
 for(const e of input.evidence){
  if(e.needsReview)continue;
  const text=e.quote.trim();
  if(e.method==='ocr'&&e.box&&/^(?:시놉시스|줄거리|작품\s*소개|공연\s*소개)$/.test(text)){
   const lines=input.evidence.filter(n=>n.method==='ocr'&&n.materialId===e.materialId&&!n.needsReview&&n.box&&n.box.y>e.box!.y&&n.box.y-e.box!.y<=500).sort((a,b)=>a.box!.y-b.box!.y||a.box!.x-b.box!.x);
   const first=lines[0];
   if(first?.box){
    const selected:typeof lines=[];let combined='';
    for(const line of lines){
     if(!line.box||Math.abs(line.box.x-first.box.x)>35||selected.length>=6)break;
     selected.push(line);combined+=(combined?' ':'')+line.quote.trim();
     const end=combined.search(/[.!?。](?=\s|$)/);
     if(end>=0){const sentence=combined.slice(0,end+1);if(sentence.length>=20&&sentence.length<=160)result.push({category:'performance',topic:'synopsis',service:null,session:null,field:'support',summary:'작품 소개 원문 일부: '+sentence,limitation:null,status:'found',citations:selected.map(n=>({evidenceId:n.id,quote:n.quote}))});break;}
    }
   }
  }
  if(/^(?:(?:윤색|연출|안무|극작|기획|작곡|각색)(?:\s*[·/·]\s*(?:윤색|연출|안무|극작|기획|작곡|각색))*)\s*[:：]?\s+[가-힣]{2,5}$/.test(text)){
   result.push(make(text,[{evidenceId:e.id,quote:e.quote}]));
  }
  if(e.method!=='ocr'||!e.box||!/^(?:출연|출연진|캐스팅)$/.test(text))continue;
  const box=e.box;
  const names=input.evidence.filter(n=>n.method==='ocr'&&n.materialId===e.materialId&&!n.needsReview&&n.box&&n.id!==e.id&&
   n.box.x>=box.x+box.width&&n.box.y>=box.y-15&&n.box.y-box.y<=500&&n.box.width<=180&&/^[가-힣]{2,5}$/.test(n.quote.trim()))
   .sort((a,b)=>a.box!.y-b.box!.y||a.box!.x-b.box!.x).slice(0,15);
  if(names.length>=2)result.push(make('출연: '+names.map(n=>n.quote.trim()).join(', '),[{evidenceId:e.id,quote:e.quote},...names.map(n=>({evidenceId:n.id,quote:n.quote}))]));
 }
 return result;
}
