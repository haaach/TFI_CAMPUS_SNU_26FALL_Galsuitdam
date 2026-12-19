import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Set(['preview.html','preview.js','panel.html','panel.css','panel-view.js','cards.js','icons.js','services.js','preferences.js','panel.js','api-config.js','panel-connection.js','page-watch.js','image-readout.js','source-announcer.js','loading-narrator.js','ocr-response.js','summary-response.js','summary-errors.js','navigation.js','dom-updates.js','collection.js']);
createServer(async(req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'preview.html';
  if(req.method!=='GET'||!(files.has(file)||/^assets\/pictograms\/[a-z_]+\.png$/.test(file))){res.writeHead(404);res.end();return;}
  try{const bytes=await readFile(new URL(file,import.meta.url));res.writeHead(200,{'Content-Type':file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':file.endsWith('.png')?'image/png':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(bytes);}catch{res.writeHead(404);res.end();}
}).listen(8799,'127.0.0.1',()=>console.log('디자인 미리보기: http://127.0.0.1:8799 (종료: Ctrl+C)'));
