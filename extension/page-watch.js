export function isPerformanceUrl(url){return /^https:\/\/(tickets\.interpark\.com\/goods\/\d+|nol\.yanolja\.com\/ticket\/products\/\d+)(?:[/?#]|$)/.test(url||'');}
// 열린 패널이 자신의 창만 관찰한다. 로딩 시작 때 즉시 무효화하고, 완료 후 한 번 분석한다.
export function watchPage(tabs,{onReset,onStart,onUnsupported,onError=()=>{},delay=350}){
  let windowId=null,currentTab=null,key=null,started=false,serial=0,timer=null,disposed=false;
  async function inspect(reload=false){
    const sequence=++serial;clearTimeout(timer);
    try{
      const [tab]=await tabs.query(windowId===null?{active:true,currentWindow:true}:{active:true,windowId});
      if(disposed||sequence!==serial)return;
      if(tab?.windowId!==undefined&&windowId===null)windowId=tab.windowId;
      const next=`${tab?.id??'none'}:${tab?.pendingUrl||tab?.url||''}`;
      if(next!==key||reload){key=next;started=false;currentTab=tab?.id;onReset(tab);}
      if(!tab||!isPerformanceUrl(tab.pendingUrl||tab.url)){onUnsupported(tab);return;}
      if(tab.status==='loading'||started)return;
      const expected=key;
      timer=setTimeout(()=>{if(disposed||sequence!==serial||key!==expected||started)return;started=true;onStart(tab);},delay);
    }catch{if(!disposed&&sequence===serial)onError();}
  }
  const activated=info=>{if(windowId===null||info.windowId===windowId)inspect();};
  const updated=(id,info)=>{if(id===currentTab&&(info.url||info.status))inspect(info.status==='loading');};
  tabs.onActivated.addListener(activated);tabs.onUpdated.addListener(updated);inspect();
  return {inspect,dispose(){disposed=true;serial++;clearTimeout(timer);tabs.onActivated.removeListener(activated);tabs.onUpdated.removeListener(updated);}};
}
