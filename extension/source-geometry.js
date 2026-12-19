// 수집기와 Node 회귀 검사에서 함께 사용하는 원본 픽셀 → 뷰포트 좌표 변환.
(() => {
  function validBox(box, width, height) {
    return !!box && [width,height,box.x,box.y,box.width,box.height].every(Number.isFinite)
      && width>0 && height>0 && box.x>=0 && box.y>=0 && box.width>0 && box.height>0
      && box.x+box.width<=width && box.y+box.height<=height;
  }
  function mapImageBox({box,naturalWidth,naturalHeight,content,fit='fill',position='50% 50%'}) {
    if(!validBox(box,naturalWidth,naturalHeight)||!content||![content.x,content.y,content.width,content.height].every(Number.isFinite)||content.width<=0||content.height<=0)return null;
    const parts=position.trim().split(/\s+/);
    if(parts.length!==2||!parts.every(p=>/^-?\d+(?:\.\d+)?%$/.test(p)))return null;
    const [px,py]=parts.map(p=>parseFloat(p)/100);
    let sx=content.width/naturalWidth,sy=content.height/naturalHeight;
    if(fit==='contain')sx=sy=Math.min(sx,sy);
    else if(fit==='cover')sx=sy=Math.max(sx,sy);
    else if(fit==='none')sx=sy=1;
    else if(fit==='scale-down')sx=sy=Math.min(1,sx,sy);
    else if(fit!=='fill')return null;
    const x=content.x+(content.width-naturalWidth*sx)*px+box.x*sx;
    const y=content.y+(content.height-naturalHeight*sy)*py+box.y*sy;
    const left=Math.max(content.x,x),top=Math.max(content.y,y);
    const right=Math.min(content.x+content.width,x+box.width*sx);
    const bottom=Math.min(content.y+content.height,y+box.height*sy);
    return right>left&&bottom>top ? {x:left,y:top,width:right-left,height:bottom-top} : null;
  }
  globalThis.PerformanceSourceGeometry={validBox,mapImageBox};
})();
