(() => {
  function createHandoff(doc=document,win=window){
    let pending=null;const events=[],started=Date.now();
    const record=phase=>{events.push({ms:Date.now()-started,phase,pageHasFocus:doc.hasFocus(),pending:!!pending});if(events.length>40)events.shift();};
    const cancel=(reason='cancel')=>{if(pending)record(reason);pending=null;};
    const enter=phase=>{
      record(phase);
      const request=pending;
      if(!request||Date.now()>request.expires||!doc.hasFocus())return;
      win.requestAnimationFrame(()=>{
        if(pending!==request)return;
        pending=null;
        if(Date.now()<=request.expires&&doc.hasFocus()&&request.valid()){
          record('handoff-focus');request.focus();record('handoff-finished');
        }else record('handoff-invalid');
      });
    };
    win.addEventListener('focus',()=>enter('window-focus'));
    doc.addEventListener('focusin',()=>enter('document-focusin'),true);
    // 사용자가 페이지에서 직접 선택한 위치나 조작은 대기 중 요청보다 우선한다.
    doc.addEventListener('pointerdown',()=>cancel('pointer-cancel'),true);
    doc.addEventListener('keydown',event=>{
      // Chrome 영역 이동 키 자체로 대기를 취소하지 않는다. 입력 내용은 기록하지 않는다.
      if(event?.key==='F6'){record('region-key');return;}
      cancel('keyboard-cancel');
    },true);
    return {cancel,diagnostics:()=>({pending:!!pending,events:[...events]}),arm(valid,focus){pending={valid,focus,expires:Date.now()+30000};record('armed');}};
  }
  function focused(el){
    return !!el?.isConnected&&el.getRootNode().activeElement===el&&document.hasFocus();
  }
  function readingTarget(target,quote,onClose=()=>target.el.focus({preventScroll:true})){
    const host=document.createElement('div');
    host.style.cssText='all:initial;position:fixed;bottom:16px;left:16px;max-width:min(38rem,calc(100vw - 32px));z-index:2147483646;';
    const root=host.attachShadow({mode:'open'}),style=document.createElement('style');
    style.textContent='section{font:18px/1.6 system-ui;background:white;color:#172554;border:2px solid #174fc4;border-radius:8px;padding:12px;max-height:35vh;overflow:auto}p{margin:0;white-space:pre-wrap}p:focus{outline:3px solid #925100;outline-offset:2px}button{font:inherit;min-height:44px;margin-top:8px}';
    const section=document.createElement('section');section.setAttribute('aria-label','원문 읽기 보조');
    const text=document.createElement('p');text.tabIndex=-1;
    text.textContent=`${target.src?'안내 이미지에서 OCR로 읽은 문구':'상세 안내 원문'}. ${quote}`;
    const close=document.createElement('button');close.textContent='원문 읽기 보조 닫기';
    close.onclick=()=>{onClose();host.remove();};
    section.append(text,close);root.append(style,section);document.documentElement.append(host);
    return {host,text};
  }
  globalThis.PerformancePageFocus={focused,readingTarget,createHandoff};
})();
