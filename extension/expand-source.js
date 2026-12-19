(() => {
  function clippedAncestors(el,rectangles){
    const result=[];
    for(let p=el.parentElement;p&&p!==document.body&&p!==document.documentElement;p=p.parentElement){
      const s=getComputedStyle(p);
      if(!/^(hidden|clip)$/.test(s.overflowY||s.overflow)||p.scrollHeight<=p.clientHeight+2)continue;
      // 부모의 다른 내용만 잘렸다면 현재 원문은 이미 볼 수 있다.
      const boxes=rectangles?.length?rectangles:el.getBoundingClientRect?[el.getBoundingClientRect()]:[];
      const parent=p.getBoundingClientRect?.();
      if(parent&&p.clientHeight>0&&boxes.length&&boxes.every(r=>Number.isFinite(r.y??r.top)&&Number.isFinite(r.height)&&r.height>0)){
        const scale=p.offsetHeight>0?parent.height/p.offsetHeight:1;
        const top=parent.top+(p.clientTop||0)*scale,bottom=top+p.clientHeight*scale;
        if(boxes.every(r=>(r.y??r.top)>=top-2&&(r.y??r.top)+r.height<=bottom+2))continue;
      }
      result.push(p);
    }
    return result;
  }
  function expandButton(parent){
    for(let p=parent,depth=0;p&&p!==document.body&&p!==document.documentElement&&depth<3;p=p.parentElement,depth++){
      const buttons=[...p.querySelectorAll('button')].filter(b=>!b.disabled&&/^(상품\s*상세|공연\s*정보|공지사항|필수\s*확인\s*사항|할인\s*정보|이용\s*안내|상세\s*정보)?\s*(더\s*보기|펼쳐?\s*보기)\s*$/.test(b.textContent.trim()));
      if(buttons.length===1)return buttons[0];
      if(buttons.length>1)return null;
    }
    return null;
  }
  // 명시적인 원문 위치 보기 요청에만 사용한다. 분석/수집 단계에서는 호출하지 않는다.
  async function expand(el,valid,rectangles){
    let expanded=false;
    for(let attempt=0;attempt<4;attempt++){
      if(!valid())return {error:'source_changed'};
      const clipped=clippedAncestors(el,rectangles?.());
      if(!clipped.length)return {expanded};
      const parent=clipped[0],button=expandButton(parent);
      if(!button)return {error:'expand_unavailable'};
      // 과거 scrollIntoView가 overflow:hidden 내부에 남긴 스크롤을 먼저 해소한다.
      parent.scrollTop=0;
      button.click();expanded=true;
      let previous='',stable=0,opened=false;
      for(let i=0;i<50;i++){
        await new Promise(resolve=>setTimeout(resolve,40));
        if(!valid())return {error:'source_changed'};
        const rect=el.getBoundingClientRect(),signature=[rect.width,rect.height,parent.clientHeight,parent.scrollHeight].join(':');
        stable=signature===previous?stable+1:0;previous=signature;
        if(!clippedAncestors(el,rectangles?.()).includes(parent)&&stable>=3){opened=true;break;}
      }
      if(!opened)return {error:'expand_failed'};
    }
    return {error:'expand_failed'};
  }
  globalThis.PerformanceSourceExpansion={clippedAncestors,expand};
})();
