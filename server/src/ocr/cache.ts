import {z} from 'zod';
import {LocalCache,type CacheOptions} from '../cache.js';
import type {RecognizedImage} from './service.js';
const number=z.number().finite(),positive=number.positive(),nonnegative=number.nonnegative(),confidence=number.min(0).max(1).nullable();
const box={x:nonnegative,y:nonnegative,width:positive,height:positive};
const Recognized=z.object({prepared:z.object({naturalWidth:positive,naturalHeight:positive,scale:positive,
  tiles:z.array(z.object({index:nonnegative,y:nonnegative,height:positive})).max(100)}),
  lines:z.array(z.object({...box,text:z.string().min(1),minConfidence:confidence,words:z.array(z.object({...box,text:z.string(),confidence,lineBreakAfter:z.boolean().optional()}))})).max(10000),
  billedUnits:nonnegative,ocrMs:nonnegative,preprocessMs:nonnegative});
export function ocrCache(options:CacheOptions={}){return new LocalCache<RecognizedImage>('ocr',value=>{
  const parsed=Recognized.safeParse(value);return parsed.success?parsed.data:undefined;
},options);}
