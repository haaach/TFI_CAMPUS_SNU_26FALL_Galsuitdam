const names=['access','performance','images'];
const managed=new WeakSet();
export function focusElement(document,element){
  if(!element||element.hidden||element.closest?.('[hidden]'))return false;
  managed.add(document);
  try{element.focus({preventScroll:true});}finally{managed.delete(document);}
  return document.activeElement===element;
}
export const isManagedFocus=document=>managed.has(document);
export function currentView(document){return names.find(name=>document.getElementById('nav-'+name).getAttribute('aria-selected')==='true')||'access';}
export function focusCurrentTab(document){return focusElement(document,document.getElementById('nav-'+currentView(document)));}
const toolbars=new WeakSet();
export function bindFilterToolbar(document,toolbar){
  const buttons=()=>[...toolbar.querySelectorAll('button')];
  const rove=target=>{for(const button of buttons())button.tabIndex=button===target?0:-1;};
  if(!toolbars.has(toolbar)){
    toolbars.add(toolbar);
    toolbar.addEventListener('focusin',event=>{if(event.target.matches('button'))rove(event.target);});
    toolbar.addEventListener('focusout',event=>{if(!toolbar.contains(event.relatedTarget))rove(buttons().find(b=>b.getAttribute('aria-pressed')==='true')||buttons()[0]);});
    toolbar.addEventListener('keydown',event=>{
      if(event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
      const all=buttons(),index=all.indexOf(event.target);if(index<0)return;
      let target;
      if(event.key==='ArrowRight')target=all[(index+1)%all.length];
      else if(event.key==='ArrowLeft')target=all[(index+all.length-1)%all.length];
      else if(event.key==='Home')target=all[0];
      else if(event.key==='End')target=all.at(-1);
      else return;
      event.preventDefault();focusElement(document,target);
    });
  }
  rove(toolbar.contains(document.activeElement)?document.activeElement:buttons().find(b=>b.getAttribute('aria-pressed')==='true')||buttons()[0]);
}
export function bindNavigation(document,onChange=()=>{}){
  const tabs=names.map(name=>document.getElementById('nav-'+name));
  function rove(index){for(const [i,tab] of tabs.entries()){const value=i===index?0:-1;if(tab.tabIndex!==value)tab.tabIndex=value;}}
  function activate(index){
    const changed=tabs[index].getAttribute('aria-selected')!=='true';
    for(const [i,tab] of tabs.entries()){
      const selected=i===index,panel=document.getElementById('view-'+names[i]);
      if(tab.getAttribute('aria-selected')!==String(selected))tab.setAttribute('aria-selected',String(selected));
      if(tab.tabIndex!==(selected?0:-1))tab.tabIndex=selected?0:-1;
      if(panel.hidden===selected)panel.hidden=!selected;
    }
    if(changed)onChange();
  }
  for(const [index,tab] of tabs.entries()){
    tab.addEventListener('focus',()=>rove(index));
    tab.onclick=()=>{activate(index);if(document.activeElement!==tab)focusElement(document,tab);};
    tab.onkeydown=event=>{
      if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      let target;
      if(event.key==='ArrowRight')target=(index+1)%tabs.length;
      else if(event.key==='ArrowLeft')target=(index+tabs.length-1)%tabs.length;
      else if(event.key==='Home')target=0;
      else if(event.key==='End')target=tabs.length-1;
      else return; // Enter·Space는 button의 기본 click으로 선택한다.
      event.preventDefault();focusElement(document,tabs[target]);
    };
  }
  const tablist=tabs[0].parentElement;
  tablist.addEventListener('focusout',event=>{if(!tablist.contains(event.relatedTarget))rove(tabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true'));});
  document.getElementById('skip-content').onclick=event=>{
    event.preventDefault();
    const preferences=document.getElementById('preferences-screen');
    let target;
    if(!preferences.hidden)target=document.getElementById('preferences-title');
    else{
      const name=currentView(document),id=name==='access'?'results-title':name==='performance'?'performance-results-title':'images-title';
      const heading=document.getElementById(id);
      target=heading.hidden?document.getElementById('empty-'+name)||document.getElementById('view-'+name):heading;
    }
    if(focusElement(document,target))target.scrollIntoView({block:'start'});
  };
  activate(names.indexOf(currentView(document)));
}
