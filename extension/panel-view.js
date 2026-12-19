import {renderCards} from './cards.js';
import {buildServiceCards,ocrSections} from './services.js';
import {preferredCards} from './preferences.js';
import {bindNavigation,bindFilterToolbar,focusElement,focusCurrentTab} from './navigation.js';
import {renderKeyed} from './dom-updates.js';
const views=new WeakMap();
function viewState(document){
  if(!views.has(document))views.set(document,{filters:{access:null,performance:null},onChange:()=>{}});
  return views.get(document);
}
export function overviewMessage(document,id,text){
  const container=document.getElementById(id),name=id==='overview-access'?'access':'performance';
  container.hidden=true;container.parentElement.hidden=true;
  const message=document.getElementById('empty-'+name);message.hidden=false;if(message.textContent!==text)message.textContent=text;
}
export function setPreferredTopics(document,topics){
 const state=viewState(document);state.preferences=topics;state.filters.access=null;
 if(state.snapshot)renderResults(document,state.snapshot,state.locate);
}
export function bindDisplay(document,{onChange=()=>{}}={}){
  const $=id=>document.getElementById(id);viewState(document).onChange=onChange;
  bindNavigation(document,onChange);
  for(const name of ['access','performance'])$('back-'+name).onclick=()=>{
    onChange();
    const selected=$('overview-'+name).querySelector('button[aria-pressed="true"]');
    if(focusElement(document,selected))selected.scrollIntoView({block:'center',inline:'nearest'});
  };
  $('display').onclick=()=>{const on=document.body.classList.toggle('high');$('display').setAttribute('aria-pressed',String(on));};
  $('font-size').onchange=()=>{document.documentElement.style.fontSize=(18*Number($('font-size').value)/100)+'px';};
  $('show-source-text').onchange=()=>{onChange();document.body.classList.toggle('show-sources',$('show-source-text').checked);const state=viewState(document);if(state.snapshot)renderResults(document,state.snapshot,state.locate);};
  $('display-reset').onclick=()=>{onChange();document.body.classList.remove('high','show-sources');$('show-source-text').checked=false;$('display').setAttribute('aria-pressed','false');$('font-size').value='100';document.documentElement.style.fontSize='18px';const state=viewState(document);if(state.snapshot)renderResults(document,state.snapshot,state.locate);};
  $('help-dismiss').onclick=()=>{$('quick-help').open=false;focusElement(document,$('quick-help').querySelector('summary'));};
}
function overview(document,name,cards,state){
  const container=document.getElementById('overview-'+name),target=name==='access'?'cards':'performance-cards';
  container.hidden=false;container.parentElement.hidden=false;
  renderKeyed(container,[{id:null,title:'전체 보기'},...cards].map(card=>({id:card.id,key:card.title,value:card})),card=>{
    const button=document.createElement('button');
    button.type='button';button.className='topic-filter';button.textContent=card.title;button.dataset.topic=card.id||'all';
    button.setAttribute('aria-controls',target);button.setAttribute('aria-pressed',String(state.filters[name]===card.id));
    button.onclick=()=>{
      if(document.activeElement!==button)focusElement(document,button);
      state.filters[name]=card.id;state.onChange();renderResults(document,state.snapshot,state.locate);
    };
    return button;
  });
  for(const button of container.children){const pressed=String(button.dataset.topic===(state.filters[name]||'all'));if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);}
  bindFilterToolbar(document,container);
}
export function renderResults(document,snapshot,locate){
  const {materials=[],evidence=[],result=null,phase='pending'}=snapshot;
  const $=id=>document.getElementById(id),active=document.activeElement,state=viewState(document);
  const waitingFocus=document.hasFocus()&&['empty-access','empty-performance'].includes(active.id);
  const returnFocus=document.hasFocus()&&['back-access','back-performance'].includes(active.id);
  state.snapshot=snapshot;state.locate=locate;
  if(phase==='pending')state.filters={access:null,performance:null};
  const replacing=document.hasFocus()&&['cards','performance-cards','image-text'].some(id=>$(id).contains(active));
  const expanded=[...document.querySelectorAll('.evidence-details[open]')].map(el=>el.id);
  const cards=buildServiceCards(evidence,materials,result,phase);
  for(const name of ['access','performance']){
    const available=phase==='pending'?[]:cards.filter(card=>card.section===name&&card.summaryItems.length);
    const confirmed=name==='access'?preferredCards(available,state.preferences):available;
    if(!confirmed.some(card=>card.id===state.filters[name]))state.filters[name]=null;
    const selected=confirmed.find(card=>card.id===state.filters[name]);
    const containerId=name==='access'?'cards':'performance-cards',titleId=name==='access'?'results-title':'performance-results-title';
    renderCards(document,selected?[selected]:confirmed,{locate,containerId,categoryEntries:!selected,showSources:document.body.classList.contains('show-sources')});
    if(confirmed.length)overview(document,name,confirmed,state);
    else overviewMessage(document,'overview-'+name,phase==='pending'?'분석이 끝나면 결과가 여기에 표시됩니다.':result&&!result.fields.length&&evidence.length?'수집한 안내의 요약을 완료하지 못했습니다.':name==='access'&&available.length?'선택한 접근성 항목에 해당하는 요약이 없습니다.':name==='access'?'확인된 접근성 요약이 없습니다.':'확인된 공연 상세정보 요약이 없습니다.');
    if($(titleId).textContent!=='현재 페이지에서 확인한 내용')$(titleId).textContent='현재 페이지에서 확인한 내용';
    $(titleId).hidden=!confirmed.length;$('empty-'+name).hidden=confirmed.length>0;
    $('back-'+name).hidden=!confirmed.length;
    $(containerId).hidden=!confirmed.length;
  }
  for(const details of document.querySelectorAll('.evidence-details'))if(!details.open&&expanded.includes(details.id))details.open=true;
  const imageText=$('image-text');
  const images=materials.filter(m=>m.kind==='image');
  const entries=images.length?images.map((material,index)=>{
    const lines=evidence.filter(e=>e.materialId===material.id&&e.method==='ocr');
    return {id:material.id,key:JSON.stringify([index,material,lines]),value:{material,lines,index}};
  }):[{id:'empty',key:phase,value:null}];
  renderKeyed(imageText,entries,value=>{
    if(!value){const p=document.createElement('p');p.className='empty-message';p.tabIndex=0;p.textContent=phase==='pending'?'이미지의 글을 확인하고 있습니다.':'확인한 이미지 텍스트가 없습니다.';return p;}
    const {material,lines,index}=value;
    const section=document.createElement('div');section.className='image-source';
    const h=document.createElement('h3');h.textContent='안내 이미지 '+(index+1);h.tabIndex=0;section.append(h);
    if(lines.length){
      for(const block of ocrSections(lines)){
        if(block.heading){const heading=document.createElement('h4');heading.textContent=block.heading;section.append(heading);}
        if(block.parts.length){const list=document.createElement('ul');list.className='ocr-text';const item=document.createElement('li');item.className='ocr-paragraph';item.textContent=block.parts.join('\n');list.append(item);section.append(list);}
      }
      const button=document.createElement('button');button.textContent='이 이미지 글 읽어 주기';button.onclick=()=>state.locate(lines[0],lines);section.append(button);
    }else{const p=document.createElement('p');p.className='empty-message';p.textContent=material.status==='pending'?'이미지의 글을 확인 중입니다.':'이 이미지의 글을 확인하지 못했습니다.';section.append(p);}
    return section;
  });
  if(waitingFocus&&active.hidden){const name=active.id==='empty-access'?'access':'performance';focusElement(document,$('overview-'+name).querySelector('button[aria-pressed="true"]'))||focusCurrentTab(document);}
  else if(returnFocus&&active.hidden){const name=active.id==='back-access'?'access':'performance';focusElement(document,$('empty-'+name))||focusCurrentTab(document);}
  else if(replacing&&!active.isConnected)focusCurrentTab(document);
}
