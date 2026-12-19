import {bindDisplay,renderResults} from './panel-view.js';
import {icon} from './icons.js';
const response=await fetch('./panel.html');if(!response.ok)throw Error('패널 화면을 불러오지 못했습니다.');
const parsed=new DOMParser().parseFromString(await response.text(),'text/html');
document.body.replaceChildren(...[...parsed.body.childNodes].map(node=>document.importNode(node,true)));
const $=id=>document.getElementById(id);bindDisplay(document);$('quick-help').open=false;$('brand').append(icon(document,'brand'));
$('results-screen').hidden=false;$('performance').textContent='예시 공연 — 별을 걷는 사람들';$('status').textContent='예시 안내를 정리한 화면입니다.';
const samples=[
 ['guided_walk','mobility','support','접근성 회차 안내 보행 지원 제공'],
 ['guided_walk','application','application','안내 보행 지원 사전 신청 필수 · 공연장 콜센터로 문의'],
 ['audio_description','sessions','schedule','음성해설: 12월 8일 15시 회차'],
 ['touch_tour','sessions','support','터치투어: 공연 전 무대모형 체험 · 사전 신청 필수'],
 ['guide_dog','mobility','support','안내견 동반 가능 · 좌석은 사전 문의'],
 ['contact','contact','contact','공통 접근성 문의: 공연장 콜센터'],
 ['synopsis','performance','notice','시놉시스: 별을 따라 길을 찾는 두 사람의 여행'],
 ['cast','performance','notice','출연: 여행자 역 김하늘, 길잡이 역 이바다'],
 ['pricing','performance','notice','가격: 전석 30,000원 · 장애인 할인 50% · 동반 1인 포함 · 증빙 지참'],
 ['directions','performance','notice','오시는 길: 예시극장 · 역 2번 출구 · 전용 주차장 없음']
];
const evidence=samples.map(([topic,category,field,quote],i)=>({id:`e${i}`,materialId:i>5?'image-1':'html-1',quote,method:i>5?'ocr':'html',sourceLabel:i>5?'안내 이미지':'상세 안내',locator:{token:`sample-${i}`}}));
const fields=samples.map(([topic,category,field,summary],i)=>({topic,category,field,summary,service:topic,limitation:null,status:'found',evidenceIds:[`e${i}`]}));
const note=()=>{$('status').textContent='디자인 확인용 예시입니다. 실제 공연의 안내가 아닙니다.';};
renderResults(document,{materials:[{id:'html-1',kind:'html',status:'processed'},{id:'image-1',kind:'image',status:'processed'}],evidence,result:{fields,analysisStatus:'complete'},phase:'complete'},note);
for(const id of ['off','shortcut-settings'])$(id).onclick=note;
const params=new URLSearchParams(location.search),view=params.get('view');if(['access','performance','images'].includes(view))$(`nav-${view}`).click();
if(params.has('high'))$('display').click();if(params.has('size')){$('font-size').value=params.get('size');$('font-size').onchange();}
document.body.dataset.ready='true';
