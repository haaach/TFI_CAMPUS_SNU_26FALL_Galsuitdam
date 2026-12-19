import {services} from './services.js';
import {icon} from './icons.js';
import {focusElement,focusCurrentTab} from './navigation.js';
import {renderKeyed} from './dom-updates.js';
const definitions=[
 ['accessible_route','접근 가능한 경로 안내(시각 장애)'],
 ['access_desk','접근성 테이블'],['guided_walk','안내 보행 지원 · 접근성 매니저(스태프)'],
 ['vehicle_support','차량 이동 지원'],['color_glasses','색약 보조 안경'],['smart_glasses','스마트글라스'],
 ['high_contrast','고대비'],['text_resize','글자 확대 축소'],['audio_description','음성해설·화면해설'],
 ['large_print','큰글씨'],['braille','점자'],['audio_guide','사전 안내 자료(음성)'],
 ['light_warning','큰자극(강한빛 주의)'],['olfactory_material','후각 자료'],['relaxed_performance','편안한 공연'],
 ['touch_tour','터치 투어'],['tactile_material','촉각 자료'],['sensory_map_bright','감각지도(밝은)'],
 ['sensory_map_dark','감각지도(어두운)'],['sessions','접근성 회차'],['contact','문의처']
];
export const preferenceOptions=definitions.map(([id,title])=>({id,title,...(!['sessions','contact'].includes(id)?{pictogram:'assets/pictograms/'+id+'.png'}:{})}));
const known=new Set(preferenceOptions.map(t=>t.id)),key='a11y-preferences-v1';
export const normalizeSelection=ids=>Array.isArray(ids)?[...new Set(ids.filter(id=>known.has(id)))]:[];
export function readPreferences(storage){try{const data=JSON.parse(storage.getItem(key));return data?.version===1&&Array.isArray(data.topics)?normalizeSelection(data.topics):null;}catch{return null;}}
export function writePreferences(storage,ids){try{storage.setItem(key,JSON.stringify({version:1,topics:normalizeSelection(ids)}));return true;}catch{return false;}}
export function preferredCards(cards,selection){
 if(selection===null||selection===undefined)return cards;
 return normalizeSelection(selection).flatMap(id=>{
  let card=cards.find(c=>c.id===id);
  if(id==='light_warning'&&!card?.summaryItems.length){
   const generic=cards.find(c=>c.id==='sensory_warning'),pattern=services.find(c=>c.id==='light_warning').pattern;
   if(generic){const fields=generic.summaryItems.filter(f=>pattern.test(f.summary));card={...generic,id,summaryItems:fields};}
  }
  return card?.summaryItems.length?[{...card,...preferenceOptions.find(t=>t.id===id)}]:[];
 });
}
export function bindPreferences(document,{onApply,onMessage=()=>{},onAnnounce=()=>{},storage}){
 try{storage??=globalThis.localStorage;}catch{storage=null;}
 const $=id=>document.getElementById(id);let saved=readPreferences(storage),draft=[],orderTarget=null;
 const labels=new Map();
 const choiceList=$('preference-options');
 const search=$('preference-search');
 function filterOptions(){
  const query=search.value.replace(/\s/g,'').toLocaleLowerCase();let count=0;
  for(const [id,{input}] of labels){const option=preferenceOptions.find(o=>o.id===id),match=option.title.replace(/\s/g,'').toLocaleLowerCase().includes(query);input.parentElement.hidden=!match;if(match)count++;}
  $('preference-search-result').textContent=query?`${count}개 항목이 검색되었습니다. 선택한 항목과 우선순위는 유지됩니다.`:'';
  $('preference-search-clear').hidden=!query;
 }
 search.oninput=filterOptions;
 search.onkeydown=event=>{if(event.key==='Enter')event.preventDefault();};
 $('preference-search-clear').onclick=()=>{search.value='';filterOptions();focusElement(document,search);};
 for(const option of preferenceOptions){
  const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span'),order=document.createElement('span');
  input.type='checkbox';input.value=option.id;input.id='pref-'+option.id;text.textContent=option.title;order.className='selection-order';
  input.onchange=()=>{draft=input.checked?[...draft,option.id]:draft.filter(id=>id!==option.id);$('preference-message').textContent='';renderOrder();};
  label.append(input);
  if(option.pictogram){const img=document.createElement('img');img.src=option.pictogram;img.alt='';label.append(img);}else label.append(icon(document,option.id));
  label.append(text,order);choiceList.append(label);labels.set(option.id,{input,order});
 }
 function renderOrder(){
  for(const [id,{input,order}] of labels){const checked=draft.includes(id),text=checked?(draft.indexOf(id)+1)+'순위':'';if(input.checked!==checked)input.checked=checked;if(order.textContent!==text)order.textContent=text;}
  if(!draft.includes(orderTarget))orderTarget=draft[0]||null;
  const list=$('preference-order');
  renderKeyed(list,draft.map(id=>({id,key:id,value:id})),id=>{
   const option=preferenceOptions.find(o=>o.id===id),li=document.createElement('li'),label=document.createElement('label'),input=document.createElement('input'),rank=document.createElement('span'),name=document.createElement('span'),selected=document.createElement('span');
   input.type='radio';input.name='priority-target';input.value=id;input.id='priority-'+id;name.textContent=option.title;
   rank.className='priority-rank';rank.setAttribute('aria-hidden','true');name.className='priority-name';selected.className='priority-selected';selected.textContent='선택됨';selected.setAttribute('aria-hidden','true');
   input.onchange=()=>{orderTarget=id;$('preference-message').textContent='';updateOrderControls();};label.append(input,rank,name,selected);li.append(label);return li;
  });
  [...list.children].forEach((li,index)=>{li.querySelector('.priority-rank').textContent=String(index+1);});
  $('priority-count').textContent=draft.length?draft.length+'개 항목':'';
  updateOrderControls();
  $('preference-order-empty').hidden=draft.length>0;
  list.hidden=!draft.length;
  $('priority-actions').hidden=!draft.length;
 }
 function updateOrderControls(){
  for(const input of $('preference-order').querySelectorAll('input')){input.checked=input.value===orderTarget;input.parentElement.querySelector('.priority-selected').hidden=!input.checked;}
  const index=draft.indexOf(orderTarget);
  $('priority-target-name').textContent=index<0?'':preferenceOptions.find(option=>option.id===orderTarget).title;
  $('priority-up').setAttribute('aria-disabled',String(index<=0));$('priority-down').setAttribute('aria-disabled',String(index<0||index===draft.length-1));
 }
 for(const [id,direction] of [['priority-up',-1],['priority-down',1]])$(id).onclick=()=>{
  const index=draft.indexOf(orderTarget),target=index+direction;if(index<0||target<0||target>=draft.length)return;
  [draft[index],draft[target]]=[draft[target],draft[index]];renderOrder();
  $('priority-'+orderTarget).scrollIntoView({block:'nearest',inline:'nearest'});
  const message=`${target+1}순위로 이동했습니다.`;$('preference-message').textContent=message;onAnnounce(message);
 };
 function open(){draft=[...(saved||[])];renderOrder();search.value='';filterOptions();$('preference-message').textContent='';document.body.classList.add('is-configuring');$('results-screen').hidden=true;$('preferences-screen').hidden=false;$('preferences-cancel').hidden=saved===null;focusElement(document,$('preferences-title'));}
 function showResults(){document.body.classList.remove('is-configuring');$('preferences-screen').hidden=true;$('results-screen').hidden=false;}
 $('preferences-form').onsubmit=event=>{
  event.preventDefault();saved=normalizeSelection(draft);const stored=writePreferences(storage,saved);
  showResults();onApply(saved);$('preference-storage-message').textContent=stored?'':'설정을 저장하지 못했습니다. 이번 실행에만 적용합니다.';focusCurrentTab(document);if(!stored)onMessage($('preference-storage-message').textContent);
 };
 $('preferences-cancel').onclick=()=>{showResults();focusElement(document,$('edit-preferences'));};
 $('edit-preferences').onclick=open;
 if(saved===null)open();else{showResults();onApply(saved);}
 return {open};
}
