import {existsSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
type Database={exec(sql:string):void;prepare(sql:string):{get(...args:unknown[]):unknown};close():void};
export interface Quota {consume(kind:'ocr'|'openai'):boolean;close():void}
// 초기화는 별도 수동 명령으로만 수행한다. 저장소가 사라지면 재생성하지 않고 중단한다.
export function openQuota(path:string,limits:{ocr:number;openai:number;ocrHourly?:number;openaiHourly?:number},now=()=>new Date()):Quota{
 if(!isAbsolute(path)||!existsSync(path))throw Error('PUBLIC_QUOTA_DB must be an existing absolute path on persistent storage');
 const {DatabaseSync}=require('node:sqlite') as {DatabaseSync:new(path:string,options?:{readOnly?:boolean})=>Database};
 const db=new DatabaseSync(path);try{db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;');db.prepare('SELECT day, kind, used FROM quota LIMIT 1').get();}catch(e){db.close();throw e;}
 return {consume(kind){
  const iso=now().toISOString(),day=iso.slice(0,10),hour=iso.slice(0,13);
  const hourly=kind==='ocr'?limits.ocrHourly:limits.openaiHourly;
  const statement=db.prepare('INSERT INTO quota(day,kind,used) VALUES(?,?,1) ON CONFLICT(day,kind) DO UPDATE SET used=used+1 WHERE used < ? RETURNING used');
  db.exec('BEGIN IMMEDIATE');
  try{
   const dayUsed=statement.get(day,kind,limits[kind]);
   const hourUsed=dayUsed&&(!hourly||statement.get(hour,kind,hourly));
   if(!hourUsed){db.exec('ROLLBACK');return false;}
   db.exec('COMMIT');return true;
  }catch(e){db.exec('ROLLBACK');throw e;}
 },close(){db.close();}};
}
