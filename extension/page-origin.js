(() => {
  if(globalThis.PerformancePageOrigin)return;
  let origin=null,locked=false;
  const capture=()=>{
    if(locked)return;
    const selection=window.getSelection?.();
    origin={url:location.href,element:document.activeElement,range:selection?.rangeCount?selection.getRangeAt(0).cloneRange():null,x:window.scrollX,y:window.scrollY};
  };
  document.addEventListener('focusin',()=>{if(document.hasFocus())capture();},true);
  document.addEventListener('selectionchange',()=>{if(document.hasFocus())capture();});
  window.addEventListener('blur',capture);capture();
  async function restore(){
    const saved=origin;locked=false;origin=null;
    if(!saved||saved.url!==location.href)return {ok:false,error:'origin_unavailable'};
    window.focus();
    if(saved.element?.isConnected&&saved.element!==document.body&&saved.element!==document.documentElement)saved.element.focus({preventScroll:true});
    if(saved.range?.commonAncestorContainer?.isConnected){const selection=window.getSelection();selection.removeAllRanges();selection.addRange(saved.range);}
    window.scrollTo({left:saved.x,top:saved.y,behavior:'instant'});
    return {ok:document.hasFocus(),elementRestored:document.activeElement===saved.element,selectionRestored:!!saved.range?.commonAncestorContainer?.isConnected};
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(m.type==='SAVE_ORIGIN'){if(!origin||origin.url!==location.href||document.hasFocus()){locked=false;capture();}locked=true;reply({ok:!!origin});}
    if(m.type==='RESTORE_ORIGIN'){restore().then(reply);return true;}
  });
  globalThis.PerformancePageOrigin={restore};
})();
