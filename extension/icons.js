export function icon(document,name){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 32 32',fill:'none',stroke:'currentColor','stroke-width':'2.3','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);
  const paths={mobility:['M14 10v10h10l4 7','M14 15h9','M10 16a8 8 0 1 0 10 12'],contact:['M8 4l5 6-4 4c2 4 5 7 9 9l4-4 6 5c-1 5-4 6-8 4C11 25 5 19 3 11 2 7 4 5 8 4Z'],sessions:['M7 6h18a2 2 0 0 1 2 2v19H5V8a2 2 0 0 1 2-2Z','M10 3v7m12-7v7M5 14h22'],application:['M8 3h16a2 2 0 0 1 2 2v24H6V5a2 2 0 0 1 2-2Z','M11 10h10m-10 6h10m-10 6h6'],brand:['M7 17a9 9 0 0 1 18 0v7h-5v-7a4 4 0 0 0-8 0v7H7Z','M13 27h6']};
  if(name==='mobility'){const c=document.createElementNS(ns,'circle');c.setAttribute('cx','14');c.setAttribute('cy','5');c.setAttribute('r','2.5');svg.append(c);}
  Object.assign(paths,{
    guided_walk:['M10 6h.01M23 6h.01M9 11l-3 8 5 1-3 9m3-9 5 8M9 12l7 5 6-5m0 0-3 9 5 1-1 7m0-7 5 6'],
    guide_dog:['M5 15l3-5 7 2 6-2 6 5-2 3-4-1-2 10m-8-10-3 10m1-11-4 4m11-8 3-5'],
    synopsis:['M16 7C10 3 5 5 3 6v21c5-3 9-3 13 0 4-3 8-3 13 0V6c-5-3-9-3-13 1Zm0 0v20'],
    cast:['M8 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm16 0a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM2 29v-5a6 6 0 0 1 12 0v5m4 0v-5a6 6 0 0 1 12 0v5'],
    pricing:['M3 9h26v6a3 3 0 0 0 0 6v6H3v-6a3 3 0 0 0 0-6Zm18 0v18'],
    directions:['M16 29S5 19 5 12a11 11 0 0 1 22 0c0 7-11 17-11 17Zm0-12a5 5 0 1 0 0-10 5 5 0 0 0 0 10']
  });
  const warning=['M16 3 30 28H2L16 3Z','M16 11v8m0 4v1'];
  for(const key of ['stage_effects','content_warning','seat_view'])paths[key]=warning;
  for(const key of ['schedule','runtime'])paths[key]=paths.sessions;
  for(const key of ['ticket_pickup','booking_policy'])paths[key]=paths.pricing;
  for(const key of ['age','admission'])paths[key]=paths.cast;
  for(const key of ['venue','parking'])paths[key]=paths.directions;
  paths.facilities=['M5 29V5h22v24M2 29h28M11 10h2m6 0h2m-10 6h2m6 0h2m-8 13v-7h6v7'];
  for(const d of paths[name]||paths.brand){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);svg.append(p);}return svg;
}
