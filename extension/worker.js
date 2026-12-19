const ports = new Map();
const openWindows=new Map();
function post(port,message){try{port.postMessage(message);return true;}catch{ports.delete(port);return false;}}
async function restoreOrigin(tabId,windowId){
  const [current]=await chrome.tabs.query({active:true,windowId});
  if(current?.id===tabId)await chrome.tabs.sendMessage(tabId,{type:'RESTORE_ORIGIN'}).catch(()=>{});
}
function togglePanel(tab){
  if(openWindows.has(tab.windowId)||[...ports.values()].some(e=>e.windowId===tab.windowId)){
    const tabId=openWindows.get(tab.windowId)||tab.id;
    return chrome.sidePanel.close({windowId:tab.windowId}).then(async()=>{openWindows.delete(tab.windowId);await cleanup(tabId);await restoreOrigin(tabId,tab.windowId);});
  }
  // 사용자 동작 콜백에서 바로 열어 사용자 제스처를 유지한다.
  chrome.tabs.sendMessage(tab.id,{type:'SAVE_ORIGIN'}).catch(()=>{});
  const requestedAt=Date.now(),opening=chrome.sidePanel.open({windowId:tab.windowId});openWindows.set(tab.windowId,tab.id);
  // 워커가 재시작돼 열린 패널의 메모리를 잃어도 기존 패널만 닫기 요청에 응답한다.
  return opening.then(()=>chrome.runtime.sendMessage?.({type:'TOGGLE_IF_OPEN',windowId:tab.windowId,requestedAt})?.catch(()=>{})).catch(()=>openWindows.delete(tab.windowId));
}
chrome.action.onClicked.addListener(tab => {
  togglePanel(tab).catch(()=>{});
});
async function cleanup(tabId) {
  if(tabId) await chrome.tabs.sendMessage(tabId,{type:'CLEANUP'}).catch(()=>{});
  await chrome.action.setTitle({title:'갈수있談 열기'});
}
chrome.runtime.onConnect.addListener(port=>{
  if(port.name!=='panel')return;
  const entry={tabId:null,windowId:null};ports.set(port,entry);
  port.onMessage.addListener(m=>{entry.tabId=m.tabId;entry.windowId=m.windowId;if(Number.isInteger(m.tabId)&&Number.isInteger(m.windowId))openWindows.set(m.windowId,m.tabId);});
  port.onDisconnect.addListener(()=>{ports.delete(port);if(!openWindows.has(entry.windowId))cleanup(entry.tabId);});
});
chrome.sidePanel.onClosed.addListener(async info=>{
  const tabs=new Set([openWindows.get(info.windowId)]);
  openWindows.delete(info.windowId);
  for(const [port,entry] of ports){if(entry.windowId!==info.windowId)continue;tabs.add(entry.tabId);post(port,{type:'CLOSED'});}
  for(const tabId of tabs)if(tabId){await cleanup(tabId);await restoreOrigin(tabId,info.windowId);}
});
// 페이지 변경은 패널이 Tabs API로 직접 관찰한다. 포트 끊김과 워커 수명에 의존하지 않는다.
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(sender.tab && m.type==='OPEN') {chrome.sidePanel.open({windowId:sender.tab.windowId}).then(()=>reply({ok:true}),()=>reply({ok:false}));return true;}
  if(!sender.tab&&m.type==='FOCUS_PAGE'){
    (async()=>{
      if(!Number.isInteger(m.tabId)||!m.context){reply({error:'stale'});return;}
      const tab=await chrome.tabs.get(m.tabId);
      const [current]=await chrome.tabs.query({active:true,windowId:tab.windowId});
      if(current?.id!==tab.id||tab.url!==m.context.pageUrl){reply({error:'stale'});return;}
      // Chrome에 콘텐츠 탭 활성화를 요청한 뒤 실제 문서 초점 도착을 별도로 검사한다.
      await chrome.tabs.update(tab.id,{active:true});
      reply(await chrome.tabs.sendMessage(tab.id,{type:'PAGE',context:m.context,readSource:m.readSource===true}));
    })().catch(()=>reply({error:'focus_failed'}));return true;
  }
  if(m.type==='STOP'){
    (async()=>{
      const tabId=sender.tab?.id||m.tabId;
      const tab=await chrome.tabs.get(tabId);
      await chrome.sidePanel.close({windowId:tab.windowId});
      openWindows.delete(tab.windowId);await cleanup(tabId);await restoreOrigin(tabId,tab.windowId);reply({ok:true});
    })().catch(()=>reply({error:'close_failed'}));return true;
  }
});
