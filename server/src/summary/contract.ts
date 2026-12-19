import {z} from 'zod';

export const categories=['mobility','contact','sessions','application','performance'] as const;
export const performanceTopics=['synopsis','cast','pricing','schedule','runtime','age','venue','directions','parking','facilities','ticket_pickup','admission','booking_policy','stage_effects','content_warning','seat_view','basic'] as const;
export const topics=['audio_description','large_print','braille','guided_walk','touch_tour','tactile_material','audio_guide','vehicle_support','access_desk','accessible_route','smart_glasses','sensory_warning','color_glasses','high_contrast','text_resize','light_warning','olfactory_material','relaxed_performance','sensory_map_bright','sensory_map_dark','sensory_kit','guide_dog','wheelchair','sessions','contact','application',...performanceTopics] as const;
export const services=['audio_description','large_print','braille','guided_walk','touch_tour','tactile_material','audio_guide','vehicle_support','access_desk','accessible_route','smart_glasses','sensory_warning','color_glasses','high_contrast','text_resize','light_warning','olfactory_material','relaxed_performance','sensory_map_bright','sensory_map_dark','sensory_kit','guide_dog','wheelchair','other'] as const;
export const categoryTopics:Record<typeof categories[number],readonly typeof topics[number][]>= {
  mobility:['guided_walk','vehicle_support','access_desk','accessible_route','guide_dog','wheelchair'],
  sessions:['audio_description','large_print','braille','touch_tour','tactile_material','audio_guide','smart_glasses','sensory_warning','color_glasses','high_contrast','text_resize','light_warning','olfactory_material','relaxed_performance','sensory_map_bright','sensory_map_dark','sensory_kit','sessions'],
  contact:[...services.filter(s=>s!=='other'),'contact'],application:[...services.filter(s=>s!=='other'),'application'],
  performance:performanceTopics
};
export const SummaryRequest=z.object({
  schemaVersion:z.literal('1'),requestId:z.string().min(1).max(100),
  forceRefresh:z.boolean().optional(),collectionComplete:z.boolean().optional(),
  context:z.object({performanceId:z.string().min(1).max(200),pageUrl:z.string().url().max(4096)}).strict(),
  materials:z.array(z.object({id:z.string().min(1).max(100),status:z.enum(['processed','failed','blocked','not_present','not_loaded'])}).strict()).max(32),
  // 위치 토큰·URL·전체 DOM은 AI 입력에 필요하지 않다.
  evidence:z.array(z.object({id:z.string().min(1).max(200),materialId:z.string().min(1).max(100),
    quote:z.string().min(1).max(12000),method:z.enum(['html','ocr']),needsReview:z.boolean().optional(),
    box:z.object({x:z.number().nonnegative(),y:z.number().nonnegative(),width:z.number().positive(),height:z.number().positive()}).strict().optional()
  }).strict()).max(1600)
}).strict();
export type SummaryInput=z.infer<typeof SummaryRequest>;
export const Field=z.object({
  category:z.enum(categories),service:z.enum(services).nullable(),
  topic:z.enum(topics).optional(),
  session:z.string().min(1).max(160).nullable(),
  field:z.enum(['support','contact','schedule','application','deadline','condition','notice']),
  summary:z.string().min(1).max(800),limitation:z.string().min(1).max(300).nullable(),
  status:z.enum(['found','conflict']),
  citations:z.array(z.object({evidenceId:z.string().min(1).max(200),quote:z.string().min(1).max(12000)}).strict()).min(1).max(16)
}).strict();
export type SummaryField=z.infer<typeof Field>;
export const allowedFields:Record<SummaryField['category'],SummaryField['field'][]>={mobility:['support','condition','notice'],contact:['contact'],sessions:['support','schedule','notice','condition'],application:['application','deadline','condition'],performance:['support','schedule','condition','notice']};
export const Draft=z.object({fields:z.array(Field).max(32)}).strict();
export const Review=z.object({checks:z.record(z.enum(['supported','unsupported','uncertain']))}).strict();
const string={type:'string'}, nullableString={type:['string','null']};
const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const fieldSchema=(category:SummaryField['category'])=>object({
  category:{type:'string',enum:[category]},service:category==='performance'?{type:'null'}:{type:['string','null'],enum:[...services,null]},topic:{type:'string',enum:categoryTopics[category]},
  session:{type:'null'},field:{type:'string',enum:allowedFields[category]},
  summary:{type:'string',pattern:'^[^\\r\\n]{0,179}[^\\r\\n다.!?,;:·，。！？]$'},limitation:{type:'null'},status:{type:'string',enum:['found','conflict']},
  citations:{type:'array',minItems:1,maxItems:16,items:object({evidenceId:string,quote:string})}
});
export const draftSchema=object({fields:{type:'array',maxItems:32,items:{anyOf:categories.map(fieldSchema)}}});
// 후보 ID를 required에 열거해 번호 추정·중복·누락을 생성 단계에서 방지한다.
export function createReviewSchema(ids:string[]){
  return object({checks:object(Object.fromEntries(ids.map(id=>[id,{type:'string',enum:['supported','unsupported','uncertain']}])))});
}
