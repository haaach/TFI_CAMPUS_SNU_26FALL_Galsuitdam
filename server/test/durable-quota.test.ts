import {it,expect} from 'vitest';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {openQuota} from '../src/durable-quota.js';

it('영구 사용량은 재시작과 독립 연결에 유지되고 날짜별 호출 상한을 원자적으로 적용한다',()=>{
 const root=resolve('.runtime/quota-tests');mkdirSync(root,{recursive:true});const dir=mkdtempSync(join(root,'case-')),path=join(dir,'quota.sqlite');
 try{
  expect(()=>openQuota(path,{ocr:2,openai:1})).toThrow();
  execFileSync(process.execPath,['scripts/init-public-quota.mjs',path],{stdio:'pipe'});
  const date=()=>new Date('2026-12-13T01:00:00Z'),a=openQuota(path,{ocr:2,openai:1},date),b=openQuota(path,{ocr:2,openai:1},date);
  expect(a.consume('ocr')).toBe(true);expect(b.consume('ocr')).toBe(true);expect(a.consume('ocr')).toBe(false);
  expect(b.consume('openai')).toBe(true);expect(a.consume('openai')).toBe(false);a.close();b.close();
  const reopened=openQuota(path,{ocr:2,openai:1},date);expect(reopened.consume('ocr')).toBe(false);reopened.close();
  const tomorrow=openQuota(path,{ocr:2,openai:1},()=>new Date('2026-12-14T01:00:00Z'));expect(tomorrow.consume('ocr')).toBe(true);tomorrow.close();
  const morning=openQuota(path,{ocr:3,openai:1,ocrHourly:2},()=>new Date('2026-12-15T01:00:00Z'));
  expect(morning.consume('ocr')).toBe(true);expect(morning.consume('ocr')).toBe(true);expect(morning.consume('ocr')).toBe(false);morning.close();
  const later=openQuota(path,{ocr:3,openai:1,ocrHourly:2},()=>new Date('2026-12-15T02:00:00Z'));
  expect(later.consume('ocr')).toBe(true);expect(later.consume('ocr')).toBe(false);later.close();
  expect(()=>execFileSync(process.execPath,['scripts/init-public-quota.mjs',path],{stdio:'pipe'})).toThrow();
 }finally{if(!resolve(dir).startsWith(root+sep))throw Error('invalid cleanup');rmSync(dir,{recursive:true,force:true});}
});
