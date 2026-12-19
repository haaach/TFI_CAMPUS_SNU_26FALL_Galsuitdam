import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {validateOcrResponse} from '../ocr-response.js';
const geometry=readFileSync(new URL('../source-geometry.js',import.meta.url),'utf8');
const sandbox={};vm.runInNewContext(geometry,sandbox);
const {mapImageBox}=sandbox.PerformanceSourceGeometry;
const base={naturalWidth:1000,naturalHeight:2000,box:{x:100,y:600,width:300,height:40},content:{x:20,y:30,width:500,height:1000}};
test('원본 픽셀을 축소된 화면 좌표로 변환한다',()=>{
  const r=mapImageBox(base);assert.equal(r.x,70);assert.equal(r.y,330);assert.equal(r.width,150);assert.equal(r.height,20);
});
test('contain 여백과 cover 잘림을 반영한다',()=>{
  const content={x:10,y:20,width:1000,height:1000};
  assert.equal(mapImageBox({...base,content,fit:'contain'}).x,310);
  assert.equal(mapImageBox({...base,content,fit:'cover'}).y,120);
  assert.equal(mapImageBox({...base,content,fit:'cover',box:{x:0,y:0,width:100,height:100}}),null);
});
test('원본 크기, 좌표, CSS 배치가 검증되지 않으면 강조하지 않는다',()=>{
  for(const patch of [{naturalWidth:0},{box:{x:-1,y:0,width:1,height:1}},{box:{x:990,y:0,width:20,height:20}},{position:'10px 20px'},{content:{x:0,y:0,width:NaN,height:10}}])assert.equal(mapImageBox({...base,...patch}),null);
});
const images=[{materialId:'image-0',src:'https://ticketimage.interpark.com/detail.png',locatorToken:'token-1',naturalWidth:1000,naturalHeight:2000}];
const response=()=>({schemaVersion:'1',requestId:'r1',performanceId:'nol:123',materials:[{id:'image-0',kind:'image',status:'processed',image:{src:images[0].src,naturalWidth:1000,naturalHeight:2000}}],evidence:[{id:'e1',materialId:'image-0',method:'ocr',quote:'음성해설',locator:{kind:'image',token:'token-1',src:images[0].src},box:base.box}]});
test('OCR 원문·토큰·원본 크기·줄 좌표가 맞는 응답을 허용한다',()=>{
  assert.equal(validateOcrResponse(response(),'r1',{performanceId:'nol:123'},images).evidence.length,1);
});
test('다른 요청, 다른 이미지, 범위 밖 좌표, 실패 자료의 근거를 거부한다',()=>{
  for(const alter of [r=>r.requestId='old',r=>r.evidence[0].locator.token='wrong',r=>r.materials[0].image.naturalWidth=500,r=>r.evidence[0].box={x:0,y:1990,width:1,height:50},r=>r.materials[0].status='failed',r=>r.evidence.push({...r.evidence[0]})]){
    const r=response();alter(r);assert.throws(()=>validateOcrResponse(r,'r1',{performanceId:'nol:123'},images));
  }
});

// 실제 collector를 작은 DOM 모형에서 실행하여 노드 연결과 변경 감지를 검증한다.
function collectorFixture(grouped=false){
  let listener, index=0, rangeStart, sequence=0,readQuote;const scrolls=[];
  class El{
    constructor(){this.style={};this.isConnected=true;this.children=[];this.textContent='';}
    contains(el){return this.children.includes(el);}
    append(...els){this.children.push(...els);}
    attachShadow(){return new El();}
    setAttribute(){}getAttribute(){return null;}removeAttribute(){}remove(){this.isConnected=false;}
    addEventListener(){}closest(){return null;}scrollIntoView(){throw Error('내부 스크롤을 움직이면 안 됨');}querySelectorAll(){return [];}
    replaceChildren(...els){this.children=els;}
    focus(){document.activeElement=this;}getRootNode(){return document;}
  }
  const root=new El(),parent=new El();
  const image=new El();Object.assign(image,{src:'https://ticketimage.interpark.com/detail.png',currentSrc:'https://ticketimage.interpark.com/detail.png',complete:true,naturalWidth:1000,naturalHeight:2000});
  image.getBoundingClientRect=()=>({x:20,y:30,width:500,height:1000});
  root.querySelectorAll=()=>[image];
  const style={transform:'none',perspective:'none',zoom:'1',objectFit:'fill',objectPosition:'50% 50%'};
  const nodes=[0,1].map(()=>({parentElement:parent,isConnected:true,textContent:'  음성해설 11월 28일  '}));
  if(grouped){
    const span=new El();nodes[1].parentElement=span;
    span.closest=parent.closest=selector=>grouped==='div'&&!selector.includes('div')?null:parent;root.children.push(parent);
    nodes[0].textContent='예시 음성해설 수신기 사용 중 기기 소음이 발생';
    nodes[1].textContent='할 수 있습니다. 공연 중 안내를 확인해 주세요.';
  }
  parent.textContent=nodes.map(n=>n.textContent).join('');
  if(grouped==='boundary')nodes[1].textContent='■ 접근성 회차 안내';
  if(grouped==='separate'){nodes[0].textContent='엘리베이터를 이용할 수 있습니다.';nodes[1].textContent='휠체어 화장실은 3층에 있습니다.';}
  if(grouped==='adjacent'||grouped==='boundary'||grouped==='separate'){
    const next=new El();nodes[1].parentElement=next;parent.textContent=nodes[0].textContent;next.textContent=nodes[1].textContent;
    parent.parentElement=next.parentElement=root;parent.nextElementSibling=next;root.children.push(next);root.textContent=parent.textContent+next.textContent;
    parent.closest=()=>parent;next.closest=()=>next;
  }
  const document={activeElement:null,body:new El(),documentElement:new El(),addEventListener(){},
    querySelectorAll:s=>s==='.prdContents'?[root]:[],querySelector:()=>null,title:'테스트 공연',createElement:()=>new El(),
    createTreeWalker(){index=0;return {nextNode:()=>nodes[index++]||null};},
    createRange:()=>({setStart(node){rangeStart=node;},setEnd(){},getClientRects:()=>[{x:10,y:20,width:100,height:20}]})};
  const context={document,crypto:{randomUUID:()=>`t-${++sequence}`},location:{href:'https://tickets.interpark.com/goods/123'},URL,
    NodeFilter:{SHOW_TEXT:4,FILTER_REJECT:2,FILTER_ACCEPT:1},requestAnimationFrame:()=>1,cancelAnimationFrame(){},innerHeight:800,
    window:{scrollBy(value){scrolls.push(value);},focus(){}},getComputedStyle:()=>style,chrome:{runtime:{id:'extension',onMessage:{addListener:fn=>listener=fn}}},
    PerformancePageFocus:{createHandoff:()=>({cancel(){}}),readingTarget(target,quote){readQuote=quote;return {host:new El(),text:new El()};}}};
  vm.runInNewContext(geometry,context);
  vm.runInNewContext(readFileSync(new URL('../source-passages.js',import.meta.url),'utf8'),context);
  vm.runInNewContext(readFileSync(new URL('../collector.js',import.meta.url),'utf8'),context);
  const send=m=>{let result;listener(m,{id:'extension'},r=>result=r);return result;};
  const c=send({type:'COLLECT'});
  return {nodes,c,send,getRangeNode:()=>rangeStart,getReadQuote:()=>readQuote,parent,image,style,scrolls};
}

test('동일한 긴 이미지의 서로 다른 OCR 줄은 이미지 상단 대신 각 줄 좌표로 스크롤한다',()=>{
  const f=collectorFixture(),image=f.c.images[0];
  const locate=y=>f.send({type:'LOCATE',context:f.c.context,token:image.locatorToken,quote:'원문',box:{x:100,y,width:300,height:40}});
  assert.equal(locate(100).highlighted,true);assert.equal(locate(1500).highlighted,true);
  assert.ok(f.scrolls[1].top>f.scrolls[0].top+600);
});
test('인라인 요소로 나뉜 같은 문단의 문맥을 모으고 원래 노드 변경을 감지한다',()=>{
  const f=collectorFixture(true);assert.equal(f.c.evidence.length,1);
  const e=f.c.evidence[0];assert.equal(e.quote,'예시 음성해설 수신기 사용 중 기기 소음이 발생할 수 있습니다. 공연 중 안내를 확인해 주세요.');
  const m={type:'LOCATE',context:f.c.context,token:e.locator.token,quote:e.quote};
  assert.equal(f.send(m).highlighted,true);
  f.nodes[1].textContent='교체된 내용';assert.equal(f.send(m).error,'source_changed');
});
test('p가 없는 div/span 안내와 이웃 div의 명백한 이어지는 문장을 복원한다',()=>{
  for(const shape of ['div','adjacent']){
    const f=collectorFixture(shape);assert.equal(f.c.evidence.length,1);
    assert.match(f.c.evidence[0].quote,/소음이 발생할 수 있습니다/);
    assert.ok(!f.c.evidence[0].quote.startsWith('할 수'));
    const e=f.c.evidence[0];assert.equal(f.send({type:'LOCATE',context:f.c.context,token:e.locator.token,quote:e.quote}).highlighted,true);
    f.nodes[1].textContent='교체됨';assert.equal(f.send({type:'LOCATE',context:f.c.context,token:e.locator.token,quote:e.quote}).error,'source_changed');
  }
});
test('이웃 div라도 새 항목 표식은 이전 문장에 합치지 않는다',()=>{
  const f=collectorFixture('boundary');assert.equal(f.c.evidence.length,2);
  assert.equal(f.c.evidence[1].quote,'■ 접근성 회차 안내');assert.ok(!f.c.evidence[0].quote.includes('■'));
});
test('이웃한 HTML 문단의 위치 토큰을 유지한 채 전체 원문을 함께 읽는다',()=>{
 const f=collectorFixture('separate'),[a,b]=f.c.evidence;
 assert.equal(f.c.evidence.length,2);assert.equal(a.sourceContext.flowId,b.sourceContext.flowId);assert.equal(a.sourceContext.order+1,b.sourceContext.order);
 const m={type:'LOCATE',context:f.c.context,token:a.locator.token,quote:a.quote,readingParts:[a,b].map(e=>({token:e.locator.token,quote:e.quote}))};
 assert.equal(f.send(m).highlighted,true);
 f.send({type:'PAGE',context:f.c.context,readSource:true});assert.equal(f.getReadQuote(),a.quote+'\n'+b.quote);
 assert.equal(f.send({...m,readingParts:[...m.readingParts].reverse()}).error,'source_changed');
 assert.equal(f.send({...m,readingParts:[m.readingParts[0],{...m.readingParts[1],quote:'다른 내용'}]}).error,'source_changed');
 f.nodes[1].textContent='변경된 안내';assert.equal(f.send(m).error,'source_changed');
 assert.equal(f.send({type:'PAGE',context:f.c.context,readSource:true}).error,'source_changed');
});
test('떨어진 HTML 문단은 같은 자료여도 묶음 이동 요청을 거부한다',()=>{
 const f=collectorFixture(),[a,b]=f.c.evidence;
 assert.notEqual(a.sourceContext.flowId,b.sourceContext.flowId);
 const readingParts=[a,b].map(e=>({token:e.locator.token,quote:e.quote}));
 assert.equal(f.send({type:'LOCATE',context:f.c.context,token:a.locator.token,quote:a.quote,readingParts}).error,'source_changed');
});
test('OCR 읽기는 기관명과 번호를 함께 제공하고 원문 이동은 선택한 줄을 유지한다',()=>{
  const f=collectorFixture(),token=f.c.images[0].locatorToken;
  const readingParts=[{token,quote:'별빛극단'},{token,quote:'0000-1111'}];
  const m={type:'LOCATE',context:f.c.context,token,quote:'0000-1111',box:base.box,readingParts};
  assert.equal(f.send(m).highlighted,true);
  f.send({type:'PAGE',context:f.c.context,readSource:true});
  assert.equal(f.getReadQuote(),'별빛극단\n0000-1111');
  // 일반 위치 보기 이후에는 이전 그룹의 읽기 문맥을 남기지 않는다.
  const {readingParts:ignored,...single}=m;
  assert.equal(f.send(single).ok,true);
  f.send({type:'PAGE',context:f.c.context,readSource:true});
  assert.equal(f.getReadQuote(),'0000-1111');
});
test('다른 자료나 선택한 줄이 없는 읽기 그룹은 거부한다',()=>{
  const f=collectorFixture(),token=f.c.images[0].locatorToken;
  const m={type:'LOCATE',context:f.c.context,token,quote:'0000-1111',box:base.box};
  for(const readingParts of [[],null,[{token,quote:'별빛극단'}],[{token,quote:'0000-1111'},{token:f.c.evidence[0].locator.token,quote:'다른 자료'}],[{token,quote:'0000-1111'},{token,quote:''}]]){
    assert.equal(f.send({...m,readingParts}).error,'source_changed');
  }
});
test('같은 부모에 동일 문구가 둘이어도 원래 수집한 텍스트 노드로 연결한다',()=>{
  const f=collectorFixture(),e=f.c.evidence[1];
  const r=f.send({type:'LOCATE',context:f.c.context,token:e.locator.token,quote:e.quote});
  assert.equal(r.highlighted,true);assert.equal(f.getRangeNode(),f.nodes[1]);
});
test('다른 노드에 같은 문구가 남아 있어도 원래 노드가 바뀌면 이동하지 않는다',()=>{
  const f=collectorFixture(),e=f.c.evidence[0];f.nodes[0].textContent='변경됨';
  assert.equal(f.send({type:'LOCATE',context:f.c.context,token:e.locator.token,quote:e.quote}).error,'source_changed');
});
test('다른 문서나 다른 인용으로 이동 요청하면 거부한다',()=>{
  const f=collectorFixture(),e=f.c.evidence[0];
  assert.equal(f.send({type:'LOCATE',context:{...f.c.context,documentToken:'old'},token:e.locator.token,quote:e.quote}).error,'stale');
  assert.equal(f.send({type:'LOCATE',context:f.c.context,token:e.locator.token,quote:'다른 문구'}).error,'source_changed');
});
test('실제 수집기의 이미지 토큰에 OCR 줄 좌표를 연결하고 변경된 원본은 거부한다',()=>{
  const f=collectorFixture(),img=f.c.images[0];
  const m={type:'LOCATE',context:f.c.context,token:img.locatorToken,box:base.box};
  assert.equal(f.send(m).highlighted,true);
  f.image.currentSrc='https://ticketimage.interpark.com/replaced.png';
  assert.equal(f.send(m).error,'source_changed');
});
test('CSS 회전 또는 좌표 누락 시 잘못 강조하지 않고 이미지 요소로만 이동한다',()=>{
  const f=collectorFixture(),img=f.c.images[0];
  const m={type:'LOCATE',context:f.c.context,token:img.locatorToken,box:base.box};
  f.style.transform='matrix(0,1,-1,0,0,0)';
  const r=f.send(m);assert.equal(r.ok,true);assert.equal(r.highlighted,false);
  f.style.transform='none';delete m.box;assert.equal(f.send(m).highlighted,false);
});
