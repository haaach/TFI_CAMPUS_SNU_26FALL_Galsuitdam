import {bindPreferences} from './preferences.js';
import {validateOcrResponse} from './ocr-response.js';
import {validateSummaryResponse} from './summary-response.js';
import {summaryError,summaryFailureMessage} from './summary-errors.js';
import {bindDisplay,renderResults,overviewMessage,setPreferredTopics} from './panel-view.js';
import {createSourceAnnouncer} from './source-announcer.js';
import {imageReadoutText,isImageSource} from './image-readout.js';
import {createLoadingNarrator} from './loading-narrator.js';
import {createPanelConnection} from './panel-connection.js';
import {watchPage} from './page-watch.js';
import {icon} from './icons.js';
import {isManagedFocus,focusCurrentTab} from './navigation.js';
import {collectStablePage} from './collection.js';
import {API_BASE_URL} from './api-config.js';
const $=id=>document.getElementById(id),panelStartedAt=Date.now();
let tabId,windowId,context,controller,generation=0,locateSequence=0,active=true,watcher,pendingPreferenceMessage='';
const sourceAnnouncer=createSourceAnnouncer($('source-announcement'));
const loadingNarrator=createLoadingNarrator(sourceAnnouncer);
function cancelLocation(){locateSequence++;sourceAnnouncer.clear();}
let snapshot={materials:[],evidence:[],result:null,phase:'pending'};
const connection=createPanelConnection(chrome.runtime,message=>{if(message.type==='CLOSED'){active=false;generation++;loadingNarrator.clear();cancelLocation();controller?.abort();watcher?.dispose();}});
const status=(text,announce=true,finished=false,manual=false)=>{if(manual&&pendingPreferenceMessage){text+=' '+pendingPreferenceMessage;pendingPreferenceMessage='';}if($('status').textContent!==text)$('status').textContent=text;if(announce){if(manual){if(finished)loadingNarrator.clear();else loadingNarrator.manual();sourceAnnouncer.read(text);}else loadingNarrator.update(text,finished);}};
function flushPreferenceMessage(){if(pendingPreferenceMessage){const text=pendingPreferenceMessage;pendingPreferenceMessage='';status(text,true,false,true);}}
const progress=(show,text='')=>{$('progress').hidden=!show;$('progress-detail').textContent=text;};
async function sendPage(id,ctx,type,extra={}){try{return await chrome.tabs.sendMessage(id,{type,context:ctx,...extra});}catch{return {error:'unavailable'};}}
// 이미지 근거는 페이지를 움직이지 않고, 같은 묶음의 이미지 글 전체를 스크린리더 알림으로 읽는다.
function readImage(parts){
  cancelLocation();const text=imageReadoutText(parts);
  if(!text){status('이 이미지에서 읽은 글이 없습니다.',true,false,true);return;}
  status('이미지 원문을 읽고 있습니다.',false);sourceAnnouncer.read(text);
}
async function locate(e,parts=[e],{forceLocate=false}={}){
  loadingNarrator.manual();
  if(isImageSource(e)&&!forceLocate){readImage(parts);return;}
  cancelLocation();const run=generation,request=locateSequence;status('원문 위치를 확인하고 있습니다.',false);
  const readingParts=e.method==='html'&&parts.length>1?parts.map(part=>({token:part.locator.token,quote:part.quote})):undefined;
  const r=await sendPage(tabId,context,'LOCATE',{token:e.locator.token,quote:e.quote,box:e.method==='ocr'?e.box:undefined,...(readingParts?{readingParts}:{})});
  if(!active||run!==generation||request!==locateSequence)return;
  const read=!!(r.ok&&r.highlighted);
  status(!r.ok?r.error==='expand_failed'||r.error==='expand_unavailable'?'더보기를 완전히 펼치지 못했습니다. 공연 페이지의 더보기를 직접 확인해 주세요.':'원문이 바뀌었습니다. 패널을 닫았다 다시 열어 주세요.':r.highlighted?'원문 문구로 이동하고 강조했습니다.':r.kind==='image'?'안내 이미지로 이동했습니다. 이미지 안의 세부 위치는 표시하지 못했습니다.':'원문 요소로 이동했습니다.',!read,false,true);
  if(read)sourceAnnouncer.read(readingParts?parts.map(part=>part.quote).join('\n'):e.quote);
}
function draw(){renderResults(document,snapshot,locate);}
function reset(tab){
  generation++;loadingNarrator.start();cancelLocation();controller?.abort();if(tabId)sendPage(tabId,context,'CLEANUP');context=null;
  tabId=tab?.id;windowId=tab?.windowId;snapshot={materials:[],evidence:[],result:null,phase:'pending'};draw();progress(false);
  if(Number.isInteger(tabId))connection.bind({tabId,windowId});
  $('performance').textContent='';status('현재 페이지를 확인하고 있습니다.',false);
}
function unsupported(){
  progress(false);status('NOL 공연 상세페이지가 아닙니다. 공연 상세페이지로 이동하면 자동으로 확인합니다.',true,true);
  overviewMessage(document,'overview-access','NOL 공연 상세페이지에서 이용할 수 있습니다.');overviewMessage(document,'overview-performance','NOL 공연 상세페이지에서 이용할 수 있습니다.');
  $('image-text').replaceChildren();
  flushPreferenceMessage();
}
async function analyze(tab){
  if(!active)return;const run=++generation;cancelLocation();controller?.abort();const aborter=controller=new AbortController();
  const current=()=>active&&run===generation;
  const id=tab.id;tabId=id;windowId=tab.windowId;connection.bind({tabId,windowId});
  loadingNarrator.start();
  const headers=()=>({'Content-Type':'application/json'});
  status('공연 안내 분석을 시작합니다.');progress(true,'1/3 · 페이지 글과 안내 이미지 수집');
  try{
    chrome.tabs.sendMessage(id,{type:'SAVE_ORIGIN'}).catch(()=>{});
    await chrome.scripting.executeScript({target:{tabId:id},files:['source-geometry.js','source-passages.js','expand-source.js','page-focus.js','collector.js']});if(!current())return;
    const c=await collectStablePage(()=>sendPage(id,null,'COLLECT'),{current});if(!current())return;
    if(!c||c.error)throw Error('공연 안내를 확인하지 못했습니다. 페이지 로딩 후 패널을 다시 열어 주세요.');
    context=c.context;const ctx=c.context;$('performance').textContent=c.title;loadingNarrator.page(c.title);flushPreferenceMessage();
    const materials=[...c.materials],evidence=[...c.evidence];
    snapshot={materials:[...materials,...c.images.map(i=>({id:i.materialId,kind:'image',status:'pending'}))],evidence,result:null,phase:'pending'};draw();
    if(c.images.length){
      progress(true,`2/3 · 안내 이미지 ${c.images.length}개 확인`);status(`이미지 ${c.images.length}개의 글을 확인하고 있습니다.`);
      try{
        const requestId=crypto.randomUUID(),r=await fetch(`${API_BASE_URL}/v1/ocr`,{method:'POST',headers:headers(),body:JSON.stringify({schemaVersion:'1',requestId,context:{performanceId:ctx.performanceId,pageUrl:ctx.pageUrl},images:c.images}),signal:AbortSignal.any([aborter.signal,AbortSignal.timeout(70000)])});
        if(!r.ok)throw Error('ocr_failed');const data=await r.json();if(!current())return;
        validateOcrResponse(data,requestId,ctx,c.images);materials.push(...data.materials);evidence.push(...data.evidence);
      }catch{if(!current())return;materials.push(...c.images.map(i=>({id:i.materialId,kind:'image',status:'failed'})));}
    }
    if(!current())return;snapshot={materials,evidence,result:null,phase:'pending'};draw();
    if(!evidence.length){snapshot.phase='fallback';draw();status('확인할 공연 안내를 찾지 못했습니다.',true,true);return;}
    progress(true,'3/3 · 핵심 정보 정리와 근거 확인');status('핵심 정보를 정리하고 있습니다.');
    try{
      const requestId=crypto.randomUUID(),r=await fetch(`${API_BASE_URL}/v1/summary`,{method:'POST',headers:headers(),body:JSON.stringify({schemaVersion:'1',requestId,collectionComplete:c.collectionComplete!==false,context:{performanceId:ctx.performanceId,pageUrl:ctx.pageUrl},materials:materials.map(m=>({id:m.id,status:m.status})),evidence:evidence.map(e=>({id:e.id,materialId:e.materialId,quote:e.quote,method:e.method,...(e.box?{box:e.box}:{}),...(e.needsReview===undefined?{}:{needsReview:e.needsReview})}))}),signal:AbortSignal.any([aborter.signal,AbortSignal.timeout(125000)])});
      const data=await r.json();if(!current())return;if(!r.ok)throw Error(summaryError(data.error,r.status));validateSummaryResponse(data,requestId,ctx,evidence,materials);
      snapshot={materials,evidence,result:data,phase:'complete'};draw();
      if(!data.fields.length&&evidence.length){status('공연 안내는 수집했지만 요약을 완료하지 못했습니다.',true,true,true);return;}
      const partial=data.analysisStatus==='partial'||c.collectionComplete===false||materials.some(m=>m.status!=='processed');
      status(data.cacheHit?(partial?'저장된 분석 결과를 불러왔습니다. 일부 내용은 확인하지 못했습니다.':'저장된 분석 결과를 불러왔습니다.'):partial?'정리를 마쳤습니다. 일부 내용은 확인하지 못했습니다.':'정리가 끝났습니다.',true,true);
    }catch(e){if(!current())return;snapshot={materials,evidence,result:null,phase:'fallback'};draw();status(`요약을 완료하지 못했습니다. ${summaryFailureMessage(e)}`,true,true,true);}
  }catch{if(current())status('공연 안내에 연결하지 못했습니다. 페이지 로딩 후 패널을 다시 열어 주세요.',true,true,true);}
  finally{if(current())progress(false);}
}
bindDisplay(document,{onChange:()=>{loadingNarrator.interact();cancelLocation();}});$('brand').append(icon(document,'brand'));
document.addEventListener('keydown',event=>{if(event.key.length===1||['Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(event.key))loadingNarrator.interact();},true);
document.addEventListener('pointerdown',()=>loadingNarrator.interact(),true);
document.addEventListener('focusin',()=>{if(!isManagedFocus(document))loadingNarrator.interact();},true);
$('shortcut-settings').onclick=()=>chrome.tabs.create({url:'chrome://extensions/shortcuts'});
$('off').onclick=async()=>{try{const r=await chrome.runtime.sendMessage({type:'STOP',tabId});if(r?.error)throw Error();}catch{status('Chrome 사이드패널의 닫기 버튼을 사용해 주세요.',true,false,true);}};
chrome.runtime.onMessage.addListener(m=>{if(m.type==='TOGGLE_IF_OPEN'&&m.windowId===windowId&&panelStartedAt<m.requestedAt)chrome.runtime.sendMessage({type:'STOP',tabId}).catch(()=>{});});
function observe(){return watchPage(chrome.tabs,{onReset:reset,onStart:analyze,onUnsupported:unsupported,onError:()=>status('현재 페이지를 확인하지 못했습니다.',true,true,true)});}
window.addEventListener('pagehide',()=>{active=false;generation++;loadingNarrator.clear();cancelLocation();controller?.abort();watcher?.dispose();connection.close();});
chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>{if(!watcher&&tab){tabId=tab.id;windowId=tab.windowId;connection.bind({tabId,windowId});}}).catch(()=>{});
bindPreferences(document,{onAnnounce:text=>{loadingNarrator.manual();sourceAnnouncer.read(text);},onMessage:text=>{pendingPreferenceMessage=text;loadingNarrator.interact();if(context||snapshot.phase!=='pending')flushPreferenceMessage();},onApply:topics=>{setPreferredTopics(document,topics);if(!watcher){loadingNarrator.start();watcher=observe();}}});
if($('preferences-screen').hidden)focusCurrentTab(document);
