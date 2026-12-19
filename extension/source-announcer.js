// 패널의 상태 알림을 갱신한다. OS 음성이나 브라우저 영역 초점은 조작하지 않는다.
export function createSourceAnnouncer(element,{schedule=setTimeout,cancel=clearTimeout}={}){
  let revision=0,timer=null;
  function clear(){revision++;if(timer!==null)cancel(timer);timer=null;element.textContent='';}
  return {clear,read(quote){
    clear();if(typeof quote!=='string'||!quote.trim())return;
    const run=revision;
    // 같은 원문을 다시 선택해도 빈 상태에서 바뀌는 알림으로 전달한다.
    const spoken=quote.replace(/^[ \t]*[■□◆◇●•▪▫]+[ \t]*/gm,'');
    timer=schedule(()=>{if(run===revision){element.textContent=spoken;timer=null;}},120);
  }};
}
