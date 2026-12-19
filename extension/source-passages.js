(() => {
  const related=/접근성|음성\s*해설|수어|자막|터치\s*투어|휠체어|안내견|이동\s*지원|동행\s*지원|장애인|점자|큰\s*글씨|촉각|음성\s*안내|셔틀|스마트\s*글라스|감각\s*(상자|교구)|문의|연락처|콜센터|전화|\d{4}-\d{4}|\d{2,4}-\d{3,4}-\d{4}/;
  function heading(text,previous=''){const index=text.lastIndexOf('■');if(index<0)return previous;return text.slice(index).split(/-\s*(?=[가-힣0-9])|\n/)[0].slice(0,80);}
  function select(text,contextHeading='',includeGeneral=false){
    const result=[],sections=[0,...Array.from(text.matchAll(/■/g),m=>m.index)].filter((n,i,a)=>i===0||n!==a[i-1]);
    sections.push(text.length);
    const add=(start,end)=>{while(start<end&&/\s/.test(text[start]))start++;while(end>start&&/\s/.test(text[end-1]))end--;if(start<end)result.push({quote:text.slice(start,end),start,end});};
    for(let s=0;s<sections.length-1;s++){
      const start=sections[s],end=sections[s+1],section=text.slice(start,end);
      const bullet=section.search(/-\s*(?=[가-힣0-9])/),title=section.startsWith('■')?section.slice(0,bullet<0?Math.min(section.length,60):bullet):contextHeading;
      // 전용 접근성 섹션은 신청 경로·날짜·위치의 문맥을 함께 보존한다.
      if(!includeGeneral&&/할인|관람가|관람\s*연령/.test(title)&&!/접근성|휠체어석/.test(title))continue;
      const cuts=Array.from(section.matchAll(/(?<=[\s.!?])-(?=\s*[가-힣0-9])/g),m=>m.index);
      if(section.startsWith('■')&&related.test(title)&&cuts.length)cuts.shift();
      const boundaries=[0,...cuts,section.length];
      for(let i=0;i<boundaries.length-1;i++){
        const a=boundaries[i],b=boundaries[i+1],part=section.slice(a,b);
        if(includeGeneral||related.test(title)||related.test(part)||/시설\s*안내/.test(title)&&/엘리베이터|층간/.test(part))add(start+a,start+b);
      }
    }
    return result;
  }
  function span(nodes,text,passage){
    const positions=[],chars=[];
    for(const node of nodes)for(let i=0;i<node.textContent.length;i++)if(!/\s/.test(node.textContent[i])){positions.push({node,offset:i});chars.push(node.textContent[i]);}
    if(chars.join('')!==text.replace(/\s/g,''))return null;
    const start=text.slice(0,passage.start).replace(/\s/g,'').length,length=passage.quote.replace(/\s/g,'').length;
    const a=positions[start],b=positions[start+length-1];
    return a&&b?{startNode:a.node,startOffset:a.offset,endNode:b.node,endOffset:b.offset+1}:null;
  }
  globalThis.PerformanceSourcePassages={select,span,heading};
})();
