// 같은 노드는 움직이지 않는다. 읽던 위치·열린 원문·키보드 초점을 가능한 한 보존한다.
export function syncChildren(container,nodes){
  const retained=new Set(nodes);
  for(const child of [...container.children])if(!retained.has(child))container.removeChild(child);
  for(const [index,node] of nodes.entries())if(container.children[index]!==node)container.insertBefore(node,container.children[index]||null);
  while(container.children.length>nodes.length)container.removeChild(container.lastElementChild);
}
const caches=new WeakMap();
export function renderKeyed(container,entries,create){
  const previous=caches.get(container)||new Map(),next=new Map(),nodes=[];
  for(const {id,key,value} of entries){
    const old=previous.get(id),entry=old?.key===key?old:{key,node:create(value)};
    next.set(id,entry);nodes.push(entry.node);
  }
  syncChildren(container,nodes);caches.set(container,next);
}
