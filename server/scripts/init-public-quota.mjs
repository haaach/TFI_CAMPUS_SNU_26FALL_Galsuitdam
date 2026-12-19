import {openSync,closeSync,unlinkSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const path=process.argv[2];if(!path||!isAbsolute(path))throw Error('기존 영구 디스크 안의 절대 경로가 필요합니다');
const fd=openSync(path,'wx',0o600);closeSync(fd);
try{const db=new DatabaseSync(path);try{db.exec('PRAGMA synchronous=FULL; CREATE TABLE quota(day TEXT NOT NULL,kind TEXT NOT NULL,used INTEGER NOT NULL CHECK(used>0),PRIMARY KEY(day,kind));');}finally{db.close();}}
catch(e){unlinkSync(path);throw e;}
console.log('빈 사용량 저장소를 생성했습니다. 기존 파일은 덮어쓰지 않습니다.');
