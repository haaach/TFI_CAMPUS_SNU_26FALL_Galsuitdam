// 위치 토큰은 매 수집마다 바뀌므로 안정성 비교에서 제외한다. 마지막 수집의 토큰만 사용한다.
export function collectionFingerprint(result){
  return JSON.stringify({title:result.title,materials:result.materials,evidence:result.evidence?.map(e=>[e.id,e.materialId,e.quote,e.method]),images:result.images?.map(i=>[i.materialId,i.src,i.naturalWidth,i.naturalHeight])});
}
export async function collectStablePage(collect,{current=()=>true,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),attempts=9}={}){
  let previous='',equal=0,result;
  for(let attempt=0;attempt<attempts;attempt++){
    result=await collect();if(!current())return null;
    const ready=!result?.error&&(result.evidence?.length||result.images?.length)&&!result.materials?.some(m=>m.status==='not_loaded');
    const fingerprint=ready?collectionFingerprint(result):'';
    equal=fingerprint&&fingerprint===previous?equal+1:0;previous=fingerprint;
    if(ready&&equal>=2)return result;
    if(attempt+1<attempts)await sleep(400);
  }
  return result&&!result.error?{...result,collectionComplete:false}:result;
}
