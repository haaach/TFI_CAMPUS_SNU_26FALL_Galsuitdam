(() => {
  if (globalThis.__performanceA11y) return;
  globalThis.__performanceA11y = true;
  const documentToken = crypto.randomUUID();
  let targets = new Map(), selected, lastFocus = document.activeElement, helper, highlight, highlightFrame, locateRun=0;
  const imageLoads=new WeakMap();
  let selectedQuote='',selectedTargets=[],readout;
  let pageDestination=null;
  const handoff=globalThis.PerformancePageFocus?.createHandoff();
  function armPage(context){
    const el=pageDestination;
    handoff?.arm(()=>el?.isConnected&&identity()?.pageUrl===context.pageUrl&&identity()?.documentToken===context.documentToken&&selectedTargets.every(validTarget),()=>focus(el));
  }
  const temporary = new Map();
  const focusListener = e => { if (!helper?.contains(e.target)&&!readout?.host.contains(e.target)) lastFocus = e.target; };
  document.addEventListener('focusin', focusListener);
  function identity() {
    const u = new URL(location.href);
    const match = u.hostname === 'tickets.interpark.com' ? u.pathname.match(/^\/goods\/(\d+)\/?$/)
      : u.hostname === 'nol.yanolja.com' ? u.pathname.match(/^\/ticket\/products\/(\d+)\/?$/) : null;
    return match ? {performanceId: `nol:${match[1]}`, pageUrl: u.href, documentToken} : null;
  }
  function roots() {
    // 안내 영역이 식별되지 않으면 body 전체를 대신 전송하지 않는다.
    const selectors = ['.prdContents', '.productDetail', '#productDetail', '#product-detail',
      '[data-section="productDetail"]', '[data-section="notice"]', '[id="product-detail-section"]'];
    const found = selectors.flatMap(s => [...document.querySelectorAll(s)]);
    for (const heading of document.querySelectorAll('h2,h3')) {
      if (/^(상품\s*상세|공지사항|필수\s*확인\s*사항|할인\s*정보|가격|캐스팅|장소|공연\s*소개|공연\s*정보|접근성\s*안내|이용\s*안내)$/.test(heading.textContent.trim())) {
        const section = heading.closest('section,article');
        if (section) found.push(section);
      }
    }
    return [...new Set(found)].filter(e => !found.some(other => other !== e && other.contains(e)));
  }
  function token(el, quote, src, node, nodes, span) {
    if(src&&!imageLoads.has(el)){
      imageLoads.set(el,0);el.addEventListener('load',()=>imageLoads.set(el,imageLoads.get(el)+1));
    }
    const id = crypto.randomUUID(); targets.set(id, {el, quote, src,node,
      text:node?.textContent,nodes:nodes?.map(n=>({node:n,parent:n.parentElement,text:n.textContent})),
      elementText:nodes?el.textContent:null,span,load:src?imageLoads.get(el):null,width:el.naturalWidth,height:el.naturalHeight}); return id;
  }
  function validTarget(t) {
    return !!t?.el.isConnected && (!t.nodes||t.el.textContent===t.elementText&&t.nodes.every(n=>n.node.isConnected&&n.node.parentElement===n.parent&&n.node.textContent===n.text))
      && (t.nodes||!t.node || t.node.isConnected&&t.node.parentElement===t.el&&t.node.textContent===t.text)
      && (!t.src || (t.el.currentSrc||t.el.src)===t.src&&t.el.complete&&t.el.naturalWidth===t.width&&t.el.naturalHeight===t.height&&imageLoads.get(t.el)===t.load);
  }
  function clearHighlight(){cancelAnimationFrame(highlightFrame);highlight?.remove();highlight=null;}
  function rectsFor(t,box){
    if(!validTarget(t))return [];
    if(t.node){
      if(t.span){const range=document.createRange();range.setStart(t.span.startNode,t.span.startOffset);range.setEnd(t.span.endNode,t.span.endOffset);return [...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}));}
      if(t.nodes){
        const first=t.nodes[0],last=t.nodes[t.nodes.length-1],range=document.createRange();
        range.setStart(first.node,first.text.length-first.text.trimStart().length);range.setEnd(last.node,last.text.trimEnd().length);
        return [...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}));
      }
      const range=document.createRange(),start=t.text.indexOf(t.quote);
      if(start<0)return [];
      range.setStart(t.node,start);range.setEnd(t.node,start+t.quote.length);
      return [...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}));
    }
    if(!box)return [];
    // 회전·CSS zoom 등의 배치는 추측하지 않고 이미지 요소까지만 이동한다.
    for(let el=t.el;el;el=el.parentElement){
      const s=getComputedStyle(el);
      if(s.transform!=='none'||s.perspective!=='none'||s.rotate&&s.rotate!=='none'||s.scale&&s.scale!=='none'||s.translate&&s.translate!=='none'||s.zoom&&Number(s.zoom)!==1)return [];
    }
    const r=t.el.getBoundingClientRect(),s=getComputedStyle(t.el),num=v=>parseFloat(v)||0;
    const left=num(s.borderLeftWidth)+num(s.paddingLeft),right=num(s.borderRightWidth)+num(s.paddingRight);
    const top=num(s.borderTopWidth)+num(s.paddingTop),bottom=num(s.borderBottomWidth)+num(s.paddingBottom);
    const mapped=globalThis.PerformanceSourceGeometry.mapImageBox({box,naturalWidth:t.width,naturalHeight:t.height,
      content:{x:r.x+left,y:r.y+top,width:r.width-left-right,height:r.height-top-bottom},fit:s.objectFit,position:s.objectPosition});
    return mapped?[mapped]:[];
  }
  function showHighlight(t,box,readingTargets=[t]){
    const rectangles=()=>{const groups=readingTargets.map(part=>rectsFor(part,part===t?box:undefined));return groups.some(rects=>!rects.length)?[]:groups.flat();};
    const clipped=part=>globalThis.PerformanceSourceExpansion?.clippedAncestors(part.el,part.src?undefined:rectsFor(part)).length;
    clearHighlight();const rects=rectangles();if(!rects.length)return false;
    highlight=document.createElement('div');highlight.setAttribute('aria-hidden','true');
    highlight.style.cssText='all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    const shadow=highlight.attachShadow({mode:'closed'});let previous='';
    const draw=()=>{
      const rects=rectangles();if(readingTargets.some(part=>!validTarget(part)||clipped(part))||!rects.length){clearHighlight();return;}
      const signature=JSON.stringify(rects);
      if(previous!==signature)shadow.replaceChildren(...rects.map(r=>{
        const mark=document.createElement('div');
        mark.style.cssText=`position:fixed;box-sizing:border-box;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;border:3px solid #965000;outline:2px solid white;background:rgb(255 215 0 / 20%);pointer-events:none;`;
        return mark;
      }));previous=signature;highlightFrame=requestAnimationFrame(draw);
    };
    document.documentElement.append(highlight);draw();return true;
  }
  function focus(el) {
    if (!el?.isConnected) return false;
    if (!temporary.has(el)) temporary.set(el, el.getAttribute('tabindex'));
    el.setAttribute('tabindex', '-1'); el.focus({preventScroll:true}); return el.getRootNode().activeElement === el;
  }
  function cleanup() {
    handoff?.cancel();pageDestination=null;
    locateRun++;
    clearHighlight();
    readout?.host.remove();readout=null;selectedQuote='';selectedTargets=[];
    if (helper?.contains(document.activeElement)) focus(lastFocus?.isConnected ? lastFocus : document.querySelector('h1'));
    helper?.remove(); helper = null;
    for (const [el, value] of temporary) value === null ? el.removeAttribute('tabindex') : el.setAttribute('tabindex', value);
    temporary.clear(); targets.clear(); selected = null;
  }
  function installHelper() {
    if (helper?.isConnected) return;
    helper = document.createElement('div');
    const shadow = helper.attachShadow({mode:'closed'});
    const section = document.createElement('section'); section.setAttribute('aria-label','갈수있談');
    for (const [label,type] of [['사이드패널로 이동','OPEN'],['확장프로그램 끄기','STOP']]) {
      const b = document.createElement('button'); b.textContent=label;
      b.onclick=()=>chrome.runtime.sendMessage({type}).catch(()=>{}); section.append(b);
    }
    const style=document.createElement('style'); style.textContent='section{font:18px/1.6 system-ui;background:#fff;color:#172554;border:2px solid #345;padding:12px}button{font:inherit;margin:4px;min-height:44px}button:focus-visible{outline:3px solid #174fc4}';
    shadow.append(style,section); document.body.append(helper);
  }
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (m.type === 'CLEANUP') { cleanup(); reply({ok:true}); return; }
    const context = identity();
    if (!context) { reply({error:'unsupported'}); return; }
    if(m.type==='FOCUS_DIAGNOSTICS'){
      reply({version:'0.6.0',pageHasFocus:document.hasFocus(),destinationExists:!!pageDestination?.isConnected,
        destinationTag:pageDestination?.tagName||null,destinationRootFocused:!!pageDestination?.isConnected&&pageDestination.getRootNode().activeElement===pageDestination,
        handoff:handoff?.diagnostics()||null});return;
    }
    if (m.type === 'COLLECT') {
      handoff?.cancel();pageDestination=null;
      locateRun++;
      readout?.host.remove();readout=null;selectedQuote='';selectedTargets=[];
      clearHighlight();targets.clear(); selected=null; installHelper();
      const sections=roots(), materials=[], evidence=[], images=[];
      let count=0, imageCount=0, chars=0, truncated=false;
      const seenImages=new Set();
      sections.forEach((root,i)=>{
        const id=`html-${i}`; materials.push({id,kind:'html',status:'processed'});
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(node){
          return node.parentElement?.closest('script,style,noscript,button,input,textarea,select,[aria-hidden=true],nav,form') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        }});
        let node;const blocks=[];
        while ((node=walker.nextNode())) {
          const quote=node.textContent.trim(); if(!quote)continue;
          if(chars+quote.length>80000){truncated=true;break;} chars+=quote.length;
          const block=node.parentElement.closest('p,li,td,th,dd,dt,h1,h2,h3,h4,h5,h6,div,section,article');
          const key=block&&root.contains(block)?block:node,previous=blocks.at(-1);
          if(previous?.block===key&&previous.length+node.textContent.length<=12000){previous.nodes.push(node);previous.length+=node.textContent.length;}
          else blocks.push({block:key,nodes:[node],length:node.textContent.length});
        }
        const passages=[];
        for(const entry of blocks){
          const quote=entry.nodes.map(n=>(n.previousSibling?.nodeName==='BR'?'\n':'')+n.textContent).join('').trim(),previous=passages.at(-1);
          const adjacent=previous?.lastBlock?.nextElementSibling===entry.block&&previous.lastBlock.parentElement===entry.block.parentElement;
          const continuation=previous&&!/[.!?。]\s*$/.test(previous.quote)&&!/^\s*[-■•〈<]/.test(quote)&&
            (/^(할\s*수|될\s*수|있을\s*수|수\s*있|습니다|합니다)/.test(quote)||/(?:의|인한|발생|사용)\s*$/.test(previous.quote));
          if(adjacent&&continuation&&previous.quote.length+quote.length<12000){
            previous.quote+=(/발생$/.test(previous.quote)&&/^할/.test(quote)?'':' ')+quote;
            previous.nodes.push(...entry.nodes);previous.block=entry.block.parentElement;previous.lastBlock=entry.block;
          }else passages.push({...entry,quote,lastBlock:entry.block});
        }
        let headingContext='',previousPassage,flowId;
        for(const passage of passages){
          const {block,nodes,quote}=passage;
          const isHeading=/^H[1-6]$/.test(block.tagName);
          const adjacent=previousPassage?.lastBlock?.nextElementSibling===block&&previousPassage.lastBlock.parentElement===block.parentElement;
          if(!adjacent||isHeading||previousPassage?.isHeading)flowId=crypto.randomUUID();
          previousPassage={lastBlock:passage.lastBlock,isHeading};
          const grouped=block!==nodes[0],first=nodes[0];
          if(quote.length>12000){truncated=true;flowId=crypto.randomUUID();continue;}
          const selectedPassages=globalThis.PerformanceSourcePassages.select(quote,headingContext,true);
          headingContext=globalThis.PerformanceSourcePassages.heading(quote,headingContext);
          let sectionStart=-1;
          for(const part of selectedPassages){
            const marker=quote.lastIndexOf('■',part.start);
            if(marker!==sectionStart){flowId=crypto.randomUUID();sectionStart=marker;}
            const span=globalThis.PerformanceSourcePassages.span(nodes,quote,part);
            if(!span){truncated=true;flowId=crypto.randomUUID();continue;}
            const sourceContext={flowId,order:count},locatorToken=token(grouped?block:first.parentElement,part.quote,null,first,nodes,span);
            targets.get(locatorToken).sourceContext=sourceContext;
            evidence.push({id:`html-e-${count++}`,materialId:id,quote:part.quote,method:'html',sourceLabel:'상세 안내',sourceContext,locator:{kind:'element',token:locatorToken}});
          }
        }
        for(const img of root.querySelectorAll('img')) {
          const src=img.currentSrc||img.src;
          if(!src || seenImages.has(src))continue;
          // NOL 배우 프로필 사진은 안내 이미지가 아니다. 상세·할인 이미지의 OCR 한도를 보존한다.
          if(/\/PlayDictionary\/DATA\/PlayDic\/PlayDicUpload\//i.test(new URL(src,location.href).pathname))continue;
          seenImages.add(src);
          if(img.complete&&img.naturalWidth&&(img.naturalWidth<200||img.naturalHeight<100))continue;
          if(imageCount>=12){truncated=true;continue;}
          const id=`image-${imageCount++}`;
          if(!img.complete||!img.naturalWidth){materials.push({id,kind:'image',status:'not_loaded'});continue;}
          images.push({materialId:id,src,locatorToken:token(img,null,src),naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight});
        }
      });
      reply({context,title:document.querySelector('h1')?.textContent.trim()||document.title,materials,evidence,images,collectionComplete:sections.length>0&&!truncated&&!materials.some(m=>m.status==='not_loaded'),
        limitation:sections.length ? `문서에 로드된 상세 안내 ${sections.length}개 영역을 확인했습니다. 접힌 탭·교차 출처 프레임은 추가 확인이 필요합니다.${truncated?' 수집 상한을 넘은 자료는 미확인입니다.':''}` : '상세 안내 구조를 식별하지 못했습니다. 상세 안내를 연 뒤 다시 분석해 주세요.'});
      return;
    }
    if(m.context?.documentToken!==context.documentToken||m.context?.performanceId!==context.performanceId||m.context?.pageUrl!==context.pageUrl){reply({error:'stale'});return;}
    const target=m.token?targets.get(m.token):null;
    if(m.type==='LOCATE') {
      handoff?.cancel();pageDestination=null;
      if(!validTarget(target)||(target.node&&m.quote!==target.quote)){clearHighlight();reply({error:'source_changed'});return;}
      // 이미지 줄 또는 실제로 이어진 HTML 인용만 묶는다. 각 토큰·원문을 다시 검사한다.
      let readingTargets=[target];
      let readingQuote=m.quote||target.quote||'';
      if(m.readingParts!==undefined){
        const parts=m.readingParts;
        const imageParts=target.src&&Array.isArray(parts)&&parts.length<=8&&parts.every(part=>part&&targets.get(part.token)===target&&typeof part.quote==='string'&&part.quote.trim()&&part.quote.length<=4000)&&parts.some(part=>part.quote===m.quote);
        const textParts=!target.src&&Array.isArray(parts)&&parts.length<=64&&parts[0]?.token===m.token&&parts.every((part,index)=>{
          const current=part&&targets.get(part.token),previous=index?targets.get(parts[index-1]?.token):null;
          return current&&!current.src&&validTarget(current)&&part.quote===current.quote&&part.quote.length<=12000&&(!index||current.sourceContext?.flowId&&current.sourceContext.flowId===previous.sourceContext?.flowId&&current.sourceContext.order===previous.sourceContext.order+1);
        });
        if(!Array.isArray(parts)||!parts.length||!imageParts&&!textParts){
          clearHighlight();reply({error:'source_changed'});return;
        }
        if(textParts)readingTargets=parts.map(part=>targets.get(part.token));
        readingQuote=parts.map(part=>part.quote).join('\n');
      }
      const run=++locateRun;clearHighlight();
      const valid=()=>run===locateRun&&identity()?.pageUrl===m.context.pageUrl&&readingTargets.every(validTarget);
      const finish=(expanded=false)=>{
        if(!valid()){reply({error:'source_changed'});return;}
        selected=target;selectedQuote=readingQuote;selectedTargets=readingTargets;
        const rects=rectsFor(target,m.box),r=rects[0]||target.el.getBoundingClientRect();
        // 문서만 움직인다. overflow:hidden 내부 스크롤로 펼침을 흉내내지 않는다.
        window.scrollBy({top:r.y+Math.min(r.height,innerHeight/2)/2-innerHeight/2,left:0,behavior:'instant'});
        const highlighted=showHighlight(target,m.box,readingTargets);
        reply({ok:true,expanded,highlighted,kind:target.src?'image':'text',reason:highlighted?null:'geometry_unavailable'});
      };
      const expansion=globalThis.PerformanceSourceExpansion;
      const clipped=part=>expansion?.clippedAncestors(part.el,part.src?undefined:rectsFor(part)).length;
      if(readingTargets.some(clipped)){
        (async()=>{let expanded=false;for(const part of readingTargets){if(!clipped(part))continue;const result=await expansion.expand(part.el,valid,part.src?undefined:()=>rectsFor(part));if(result.error){reply(result);return;}expanded||=result.expanded;}finish(expanded);})().catch(()=>reply({error:'expand_failed'}));
        return true;
      }
      finish();
    } else if(m.type==='ARM_PAGE') {
      if(!pageDestination?.isConnected){reply({error:'source_unavailable'});return;}
      armPage(m.context);reply({pending:true});
    } else if(m.type==='PAGE') {
      if(selectedTargets.some(part=>!validTarget(part))){clearHighlight();reply({error:'source_changed'});return;}
      let el=selected?selected.el:lastFocus?.isConnected&&lastFocus!==document.body?lastFocus:document.querySelector('h1');
      if(m.readSource){
        if(!selected||!selectedQuote){reply({error:'source_unavailable'});return;}
        readout?.host.remove();
        // 이미지는 초점만 주어도 OCR 글을 읽지 못한다. 명시적 읽기 요청에만 텍스트를 제공한다.
        readout=globalThis.PerformancePageFocus.readingTarget(selected,selectedQuote,()=>{if(validTarget(selected))focus(selected.el);});el=readout.text;
      }
      window.focus();focus(el);
      pageDestination=el;
      // activeElement가 바뀌어도 패널이 여전히 입력을 받는 경우를 성공으로 간주하지 않는다.
      requestAnimationFrame(()=>{
        const ok=globalThis.PerformancePageFocus.focused(el);
        if(!ok)armPage(m.context);
        reply({ok,pending:!ok,error:ok?undefined:'browser_focus_blocked'});
      });
      return true;
    }
  });
})();
