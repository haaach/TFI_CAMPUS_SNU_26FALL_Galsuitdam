import {cp,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('../../extension/',import.meta.url));
const staging=fileURLToPath(new URL('../.runtime/public-extension/',import.meta.url));
let url;try{url=new URL(process.argv[2]);}catch{throw Error('사용법: node scripts/prepare-public-extension.mjs https://서비스이름.onrender.com');}
if(url.protocol!=='https:'||!/^[-a-z0-9]+\.onrender\.com$/.test(url.hostname)||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Render 서비스의 HTTPS 기본 주소만 입력하세요.');
await mkdir(staging,{recursive:true});const dest=await mkdtemp(join(staging,'build-'));
for(const name of await readdir(source))if(/^(?!preview|browser-check)[\w-]+\.(?:js|css|html)$/.test(name))await cp(join(source,name),join(dest,name));
await cp(join(source,'assets'),join(dest,'assets'),{recursive:true});
const manifest=JSON.parse(await readFile(join(source,'manifest.json'),'utf8'));
manifest.host_permissions=manifest.host_permissions.filter(p=>p!=='http://127.0.0.1:8787/*'&&p!=='https://tickets.interpark.com/*');
manifest.host_permissions.push(`${url.origin}/*`);
for(const entry of manifest.content_scripts)entry.matches=entry.matches.filter(p=>!p.startsWith('https://tickets.interpark.com/'));
await writeFile(join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(join(dest,'api-config.js'),`export const API_BASE_URL=${JSON.stringify(url.origin)};\n`);
console.log(`배포 검토용 폴더: ${dest}`);
