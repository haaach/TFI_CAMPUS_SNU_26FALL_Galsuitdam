import {icon} from './icons.js';
import {cleanDisplay,summarySources} from './services.js';
import {renderKeyed} from './dom-updates.js';
const callbacks=new WeakMap();
export function renderCards(document,cards,{locate=()=>{},containerId='cards',showSources=false,categoryEntries=false}={}){
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const container=document.getElementById(containerId),state=callbacks.get(container)||{};state.locate=locate;callbacks.set(container,state);
 renderKeyed(container,cards.map(card=>({id:card.id,key:JSON.stringify([card.id,card.title,card.status,card.pictogram,card.summaryItems,card.items,showSources,categoryEntries]),value:card})),card=>{
  const section=el('div',undefined,'card');section.id=containerId+'-'+card.id;
  const image=el('div',undefined,'card-icon');
  if(card.pictogram){const img=el('img');img.src=card.pictogram;img.alt='';img.setAttribute('aria-hidden','true');image.append(img);}else image.append(icon(document,card.id));
  const content=el('div',undefined,'card-content'),heading=el('div',undefined,'card-heading'),title=el('h3',card.title);
  title.id=section.id+'-title';heading.append(title);
  const enterAtHeading=categoryEntries&&card.summaryItems?.length>0;
  if(enterAtHeading)title.tabIndex=0;
  const labels={conflict:'안내가 서로 다름',unknown:'원문만 확인',pending:'확인 중'};
  if(card.status!=='found')heading.append(el('p',labels[card.status]||'안내 미확인','badge '+card.status));
  if(!enterAtHeading)content.append(heading);
  const values=el('ul',undefined,enterAtHeading?'card-values category-values':'card-values');
  // 제목부터 같은 목록에 진입한다. 개수는 기본 목록 문맥으로 전달하며 따로 중복하지 않는다.
  if(enterAtHeading){values.setAttribute('role','list');values.setAttribute('aria-labelledby',title.id);}
  for(const [fieldIndex,field] of (card.summaryItems||[]).entries()){
   const item=el('li',undefined,'summary-entry');
   if(enterAtHeading&&fieldIndex===0)item.append(heading);
   const text=el('p',cleanDisplay(field.summary),'summary-text'),actions=el('div',undefined,'summary-actions');
   text.tabIndex=0;
   text.id=section.id+'-item-'+fieldIndex+'-text';
   const groups=summarySources(card,field);
   const counts={html:groups.filter(group=>group.parts[0].method!=='ocr').length,ocr:groups.filter(group=>group.parts[0].method==='ocr').length};
   const seen={html:0,ocr:0};
   for(const [index,group] of groups.entries()){
    const first=group.parts[0],isImage=first.method==='ocr';
    const kind=isImage?'ocr':'html';seen[kind]++;
    const suffix=showSources?(groups.length>1?' '+(index+1):''):(counts[kind]>1?' '+seen[kind]:'');
    if(!showSources&&!isImage){
     const button=el('button','원문 보기·듣기'+suffix,'source-link');
     button.onclick=()=>state.locate(first,group.parts);actions.append(button);continue;
    }
    const details=el('details',undefined,'evidence-details');
    details.id=section.id+'-item-'+fieldIndex+'-source-'+index;
    const summary=el('summary',(!showSources&&isImage?'이미지 속 텍스트 확인':'원문 확인')+suffix,'source-link');details.append(summary);
    const source=el('div',undefined,'source');
    if(isImage){
     const read=el('button','이미지 글 읽어 주기','source-link');read.onclick=()=>state.locate(first,group.parts);source.append(read);
    }
    const quotes=el('ul',undefined,'source-quotes');
    const li=el('li'),quote=el('p',group.parts.map(part=>cleanDisplay(part.quote)).join('\n'),'source-quote');li.append(quote);quotes.append(li);
    source.append(quotes);
    if(group.parts.some(e=>e.needsReview))source.append(el('p','숫자·날짜 등 추출 결과 확인 필요','review'));
    if(!isImage||showSources){
     const button=el('button','원문 위치 보기','source-link');button.onclick=()=>state.locate(first,group.parts,{forceLocate:true});source.append(button);
    }
    details.append(source);actions.append(details);
   }
   item.append(text,actions);values.append(item);
  }
  if(values.children.length)content.append(values);else content.append(el('p','확인된 요약이 없습니다.','card-empty'));
  section.append(image,content);return section;
 });
}
