import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderCards} from '../cards.js';
import {summarySources} from '../services.js';
function dom(){
 class El{constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.attributes={};}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(k,v){this.attributes[k]=v;}focus(){this.focused=true;}insertBefore(child,before){const old=this.children.indexOf(child);if(old>=0)this.children.splice(old,1);this.children.splice(before?this.children.indexOf(before):this.children.length,0,child);}removeChild(child){this.children.splice(this.children.indexOf(child),1);}get lastElementChild(){return this.children.at(-1);}}
 const cards=new El('div');return {cards,createElement:tag=>new El(tag),createElementNS:(_,tag)=>new El(tag),createTextNode:text=>new El('#text',text),getElementById:()=>cards};
}
const all=e=>[e,...e.children.flatMap(all)];
const evidence=(id,method='html',materialId=method)=>({id,method,materialId,quote:'근거 '+id,locator:{token:id}});
const field=(id,...ids)=>({id,summary:'요약 '+id,evidenceIds:ids,citations:ids.map(evidenceId=>({evidenceId}))});
const card=(items,summaryItems)=>({id:'contact',title:'문의처',status:'found',items,summaryItems});
test('변하지 않은 카드는 같은 노드를 유지하며 최신 원문 콜백을 사용한다',()=>{
 const d=dom(),a=card([evidence('a')],[field('1','a')]),b={...card([evidence('b')],[field('2','b')]),id:'other'};let value;
 renderCards(d,[a,b],{locate:()=>value='old'});const first=d.cards.children[0],second=d.cards.children[1];
 renderCards(d,[a,b],{locate:()=>value='new'});assert.equal(d.cards.children[0],first);assert.equal(d.cards.children[1],second);
 all(first).find(e=>e.tag==='button').onclick();assert.equal(value,'new');
 renderCards(d,[{...a,title:'수정된 문의처'},b]);assert.notEqual(d.cards.children[0],first);assert.equal(d.cards.children[1],second);
});
test('서로 다른 요약에 서로의 근거와 미인용 원문을 붙이지 않는다',()=>{
 const a=evidence('a'),b=evidence('b'),extra=evidence('extra');
 const c={...card([a,b],[field('1','a'),field('2','b')]),additionalSources:[extra]};
 assert.deepEqual(summarySources(c,c.summaryItems[0]).flatMap(g=>g.parts),[a]);
 assert.deepEqual(summarySources(c,c.summaryItems[1]).flatMap(g=>g.parts),[b]);
});
test('인용 근거가 없는 요약에는 임의 원문 버튼을 만들지 않는다',()=>{
 const d=dom();renderCards(d,[card([evidence('a')],[field('1')])]);assert.equal(all(d.cards).filter(e=>e.tag==='button'||e.tag==='details').length,0);
});
test('체크하지 않은 HTML 요약은 바로 이동·듣기 버튼만 제공한다',()=>{
 const d=dom(),e=evidence('a');let located;renderCards(d,[card([e],[field('1','a')])],{locate:value=>located=value});
 const nodes=all(d.cards),button=nodes.find(e=>e.tag==='button');
 assert.equal(button.textContent,'원문 보기·듣기');assert.equal(nodes.some(e=>e.tag==='details'||e.className==='source'),false);
 button.onclick();assert.equal(located,e);assert.equal(nodes.find(e=>e.className==='summary-entry').tag,'li');
});
test('요약의 정적 문장만 Tab으로 읽고 목록과 원문 동작을 별도로 유지한다',()=>{
 const d=dom();renderCards(d,[card([evidence('a'),evidence('b')],[field('1','a'),field('2','b')])]);
 const entries=all(d.cards).filter(e=>e.className==='summary-entry');assert.equal(entries.length,2);
 for(const entry of entries){assert.equal(entry.tabIndex,undefined);assert.equal(entry.tag,'li');assert.equal(entry.children[0].tag,'p');assert.equal(entry.children[0].tabIndex,0);assert.equal(entry.children[0].className,'summary-text');assert.equal(entry.children[0].attributes.role,undefined);assert.equal(entry.children[1].className,'summary-actions');}
 assert.equal(new Set(entries.map(entry=>entry.children[0].id)).size,2);
 assert.ok(all(d.cards).filter(e=>e.tag==='button'||e.tag==='summary').every(e=>!e.attributes['aria-label']));
});
test('전체 보기는 첫 목록 안의 제목부터 진입하고 별도 개수 문구 없이 기본 목록 구조를 유지한다',()=>{
 const d=dom(),c=card([evidence('a')],[field('1','a'),field('2','a'),field('3','a')]);
 renderCards(d,[c],{categoryEntries:true});
 let nodes=all(d.cards),heading=nodes.find(e=>e.tag==='h3'),list=nodes.find(e=>e.className==='card-values category-values');assert.equal(heading.tabIndex,0);assert.equal(heading.children.length,0);assert.equal(list.tag,'ul');assert.equal(list.attributes.role,'list');assert.equal(list.children.length,3);assert.equal(list.children[0].children[0].children[0],heading);assert.equal(list.children[0].children[1].className,'summary-text');assert.ok(!nodes.some(e=>e.className?.includes('category-count')));
 assert.equal(nodes.filter(e=>e.className==='summary-text'&&e.tabIndex===0).length,3);
 assert.equal(list.attributes['aria-labelledby'],heading.id);
 renderCards(d,[c],{categoryEntries:false});nodes=all(d.cards);heading=nodes.find(e=>e.tag==='h3');assert.equal(heading.tabIndex,undefined);assert.equal(heading.children.length,0);
 assert.equal(nodes.find(e=>e.className==='card-values').attributes['aria-labelledby'],undefined);
});
test('이미지 원문은 체크 여부와 무관하게 실제 목록으로 표시하고 읽기 버튼을 근거명 바로 아래에 둔다',()=>{
 const d=dom(),a=evidence('a','ocr','img'),b=evidence('b','ocr','img');let parts;
 renderCards(d,[card([a,b],[field('1','a','b')])],{locate:(_,p)=>parts=p});
 const nodes=all(d.cards),source=nodes.find(e=>e.className==='source');
 assert.equal(nodes.find(e=>e.tag==='summary').textContent,'이미지 속 텍스트 확인');
 assert.equal(source.children[0].textContent,'이미지 글 읽어 주기');assert.ok(nodes.every(e=>e.className!=='source-label'));
 assert.equal(source.children[1].className,'source-quotes');assert.equal(source.children[1].children.length,1);
 assert.equal(source.children[1].children[0].children[0].textContent,'근거 a\n근거 b');
 source.children[0].onclick();assert.deepEqual(parts,[a,b]);assert.ok(nodes.every(e=>!e.className?.includes('sr-only')));
});
test('표시 체크 시 HTML 원문 목록과 위치 보기 버튼이 같은 펼침에 있다',()=>{
 const d=dom(),e=evidence('a');let options;renderCards(d,[card([e],[field('1','a')])],{showSources:true,locate:(_,__,o)=>options=o});
 const nodes=all(d.cards);assert.ok(nodes.some(e=>e.tag==='details'));assert.ok(nodes.some(e=>e.className==='source-quotes'));
 nodes.find(e=>e.tag==='button'&&e.textContent==='원문 위치 보기').onclick();assert.deepEqual(options,{forceLocate:true});
});
test('표시 체크 시 이미지도 읽기와 명시적인 원문 위치 이동을 제공한다',()=>{
 const d=dom();let options;renderCards(d,[card([evidence('a','ocr')],[field('1','a')])],{showSources:true,locate:(_,__,o)=>options=o});
 const nodes=all(d.cards);assert.ok(nodes.some(e=>e.tag==='button'&&e.textContent==='이미지 글 읽어 주기'));
 nodes.find(e=>e.tag==='button'&&e.textContent==='원문 위치 보기').onclick();assert.equal(options.forceLocate,true);
});
test('여러 HTML 인용은 각각 다른 위치로 이동하며 단일 이미지 묶음과 구분한다',()=>{
 const a=evidence('a'),b=evidence('b');assert.equal(summarySources(card([a,b],[]),field('1','a','b')).length,2);
});
test('실제로 이어진 HTML 인용은 한 동작과 한 원문 목록으로 묶는다',()=>{
 const a={...evidence('a'),sourceContext:{flowId:'flow',order:0}},b={...evidence('b'),sourceContext:{flowId:'flow',order:1}};
 const c=card([a,b],[field('1','a','b')]);let located;
 for(const showSources of [false,true]){
  const d=dom();renderCards(d,[c],{showSources,locate:(first,parts)=>located=[first,parts]});
  const actions=all(d.cards).find(e=>e.className==='summary-actions');assert.equal(actions.children.length,1);
  const button=all(actions).find(e=>e.tag==='button');button.onclick();assert.deepEqual(located,[a,[a,b]]);
  if(showSources)assert.equal(all(actions).find(e=>e.className==='source-quotes').children[0].children[0].textContent,'근거 a\n근거 b');
 }
});
test('제목만 있는 인용은 원문 동작에서 제외하고 구체적인 내용은 남긴다',()=>{
 for(const method of ['html','ocr']){
  const a={...evidence('a',method),quote:'■ 시설 안내'},b={...evidence('b',method),quote:'엘리베이터는 공연 시작 1시간 전부터 이용 가능합니다.'};
  const d=dom();renderCards(d,[card([a,b],[field('1','a','b'),field('2','a')])],{showSources:true});
  const actions=all(d.cards).filter(e=>e.className==='summary-actions');
  assert.equal(actions[0].children.length,1);assert.equal(actions[1].children.length,0);
  assert.equal(all(actions[0]).find(e=>e.className==='source-quote').textContent,b.quote);
 }
});
test('한 요약의 원문 동작만 위에서부터 번호를 붙이며 이미지의 여러 줄은 하나로 센다',()=>{
 const a=evidence('a'),b=evidence('b','ocr','img'),c=evidence('c','ocr','img'),d=evidence('d');
 for(const showSources of [false,true]){
  const document=dom(),located=[];
  renderCards(document,[card([a,b,c,d],[field('1','a','b','c','d'),field('2','a','d'),field('3','a')])],{showSources,locate:(first,parts)=>located.push([first,parts])});
  const actions=all(document.cards).filter(e=>e.className==='summary-actions');
  assert.deepEqual(actions.map(action=>action.children.map(e=>e.tag==='details'?e.children[0].textContent:e.textContent)),showSources?
   [['원문 확인 1','원문 확인 2','원문 확인 3'],['원문 확인 1','원문 확인 2'],['원문 확인']]:
   [['원문 보기·듣기 1','이미지 속 텍스트 확인','원문 보기·듣기 2'],['원문 보기·듣기 1','원문 보기·듣기 2'],['원문 보기·듣기']]);
  for(const action of actions[0].children)all(action).find(e=>e.tag==='button').onclick();
  assert.deepEqual(located,[[a,[a]],[b,[b,c]],[d,[d]]]);
 }
});
test('체크하지 않으면 이미지와 HTML 원문을 각각 독립적으로 번호 매긴다',()=>{
 const a=evidence('a'),b=evidence('b','ocr','img1'),c=evidence('c'),d=evidence('d','ocr','img2');
 const document=dom();renderCards(document,[card([a,b,c,d],[field('1','a','b','c','d')])]);
 const actions=all(document.cards).find(e=>e.className==='summary-actions');
 assert.deepEqual(actions.children.map(e=>e.tag==='details'?e.children[0].textContent:e.textContent),['원문 보기·듣기 1','이미지 속 텍스트 확인 1','원문 보기·듣기 2','이미지 속 텍스트 확인 2']);
});
test('기본 배지는 제거하고 상충 안내·장식 이미지 낭독 제외는 유지한다',()=>{
 const d=dom();renderCards(d,[{...card([],[]),status:'conflict'},card([],[])]);const nodes=all(d.cards);
 assert.deepEqual(nodes.filter(e=>e.className?.startsWith('badge')).map(e=>e.textContent),['안내가 서로 다름']);
 assert.ok(nodes.filter(e=>e.tag==='svg').every(e=>e.attributes['aria-hidden']==='true'));
});
