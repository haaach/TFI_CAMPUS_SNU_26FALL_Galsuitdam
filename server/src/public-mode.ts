export interface PublicMode {ocrDailyLimit:number;summaryDailyLimit:number}
export function loadPublicMode(env:NodeJS.ProcessEnv):PublicMode|undefined{
 if(env.PUBLIC_API_MODE!=='true')return undefined;
 if(env.PUBLIC_API_ACKNOWLEDGE_UNAUTHENTICATED!=='true')throw Error('Public API requires explicit acknowledgement of unauthenticated access');
 const number=(name:string)=>{const value=Number(env[name]);if(!Number.isInteger(value)||value<1||value>10000)throw Error(`${name} must be an integer from 1 to 10000`);return value;};
 return {ocrDailyLimit:number('PUBLIC_OCR_DAILY_LIMIT'),summaryDailyLimit:number('PUBLIC_SUMMARY_DAILY_LIMIT')};
}
export function validPublicInput(value:unknown,route:string){
 if(!value||typeof value!=='object')return false;
 const body=value as {context?:{pageUrl?:string;performanceId?:string};forceRefresh?:boolean;images?:Array<{dataBase64?:string}>};
 try{
  const url=new URL(body.context?.pageUrl||''),match=url.pathname.match(/^\/ticket\/products\/(\d+)\/?$/);
  return url.protocol==='https:'&&url.hostname==='nol.yanolja.com'&&!url.username&&!url.password&&!url.port&&!!match&&body.context?.performanceId===`nol:${match[1]}`&&!body.forceRefresh&&
    (route!=='/v1/ocr'||Array.isArray(body.images)&&body.images.every(image=>image&&typeof image==='object'&&!image.dataBase64));
 }catch{return false;}
}
