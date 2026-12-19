import {mkdir,readFile,readdir,rename,stat,unlink,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';

export interface CacheOptions {directory?:string;ttlMs?:number;maxEntries?:number;now?:()=>number}
interface Entry<T> {expires:number;value:T}
// 원문/인용을 포함하므로 .runtime 안에 보관한다. API 키·URL·위치 토큰·이미지 바이트는 저장하지 않는다.
export class LocalCache<T>{
  private readonly memory=new Map<string,Entry<T>>();
  private readonly directory?:string;
  private readonly ttl:number;
  private readonly max:number;
  private readonly now:()=>number;
  private writes:Promise<void>=Promise.resolve();
  constructor(namespace:string,private readonly decode:(value:unknown)=>T|undefined,options:CacheOptions={}){
    if(!/^[a-z-]+$/.test(namespace))throw Error('invalid cache namespace');
    this.directory=options.directory?resolve(options.directory,namespace):undefined;
    this.ttl=options.ttlMs??7*86400000;this.max=options.maxEntries??32;this.now=options.now??Date.now;
  }
  private remember(key:string,entry:Entry<T>){
    this.memory.delete(key);this.memory.set(key,entry);
    while(this.memory.size>this.max)this.memory.delete(this.memory.keys().next().value!);
  }
  async get(key:string):Promise<T|undefined>{
    if(!/^[a-f0-9]{64}$/.test(key))throw Error('invalid cache key');
    let entry=this.memory.get(key);
    if(entry&&entry.expires<=this.now()){this.memory.delete(key);entry=undefined;}
    if(!entry&&this.directory){
      try{
        const file=join(this.directory,key+'.json'),info=await stat(file);
        if(info.size>2*1024*1024)return;
        const data=JSON.parse(await readFile(file,'utf8'));
        if(data.version!==1||!Number.isFinite(data.expires)||data.expires<=this.now())return;
        const value=this.decode(data.value);if(value===undefined)return;
        entry={expires:data.expires,value};this.remember(key,entry);
      }catch{return;}
    }
    return entry?structuredClone(entry.value):undefined;
  }
  async set(key:string,value:T,ttlMs=this.ttl){
    if(!/^[a-f0-9]{64}$/.test(key))throw Error('invalid cache key');
    const entry={expires:this.now()+ttlMs,value:structuredClone(value)};this.remember(key,entry);
    if(!this.directory)return;
    const directory=this.directory;
    this.writes=this.writes.then(async()=>{
      const body=JSON.stringify({version:1,...entry});if(Buffer.byteLength(body)>2*1024*1024)return;
      await mkdir(directory,{recursive:true,mode:0o700});
      const target=join(directory,key+'.json'),temp=join(directory,key+'.'+randomUUID()+'.tmp');
      try{await writeFile(temp,body,{mode:0o600});await rename(temp,target);}finally{await unlink(temp).catch(()=>{});}
      const files=await Promise.all((await readdir(directory)).filter(name=>/^[a-f0-9]{64}\.json$/.test(name)).map(async name=>({name,mtime:(await stat(join(directory,name))).mtimeMs})));
      files.sort((a,b)=>b.mtime-a.mtime);
      await Promise.all(files.slice(this.max).map(file=>unlink(join(directory,file.name)).catch(()=>{})));
    }).catch(()=>{/* 읽기 전용·용량 부족은 분석 실패로 전파하지 않는다. */});
    await this.writes;
  }
}
