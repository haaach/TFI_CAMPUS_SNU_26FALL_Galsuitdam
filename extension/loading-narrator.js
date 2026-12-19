// 상태는 짧게 알리고, 키 조작 직후에는 잠시 기다린다. 음성 큐 자체는 조작하지 않는다.
export function createLoadingNarrator(announcer,{schedule=setTimeout,cancel=clearTimeout,now=Date.now,waitMs=20000,repeatMs=30000,quietMs=1200}={}){
  let timer=null,waiter=null,revision=0,waitingRevision=0,title='',titleSpoken=false,last='',pending='',current='',running=false,quietUntil=0,started=0;
  const cancelSpeech=()=>{revision++;if(timer!==null)cancel(timer);timer=null;pending='';};
  const cancelWait=()=>{waitingRevision++;if(waiter!==null)cancel(waiter);waiter=null;};
  function enqueue(text,{repeat=false}={}){
    if(!text||text===pending||!repeat&&text===last)return;
    cancelSpeech();pending=text;const run=revision;
    const speak=()=>{
      if(run!==revision)return;
      if(now()<quietUntil){timer=schedule(speak,quietUntil-now());return;}
      timer=null;pending='';announcer.read((!titleSpoken&&title?title+'. ':'')+text);if(title)titleSpoken=true;last=text;
    };
    timer=schedule(speak,Math.max(300,quietUntil-now()));
  }
  function wait(delay){
    cancelWait();if(!running)return;const run=waitingRevision;
    waiter=schedule(()=>{
      if(run!==waitingRevision||!running)return;
      waiter=null;enqueue(`아직 분석을 진행하고 있습니다. 시작 후 ${Math.floor((now()-started)/1000)}초가 지났습니다.`,{repeat:true});wait(repeatMs);
    },delay);
  }
  function clear(){cancelSpeech();cancelWait();running=false;announcer.clear();}
  return {
    clear,
    start(){clear();title='';titleSpoken=false;last='';current='';quietUntil=0;started=now();},
    page(value){title=value;},
    interact(){quietUntil=now()+quietMs;},
    // 직접 요청한 원문/상태와 대기 안내를 같은 순간에 겹치지 않는다.
    manual(){cancelSpeech();if(running)wait(repeatMs);},
    update(text,finished=false){
      const changed=text!==current;current=text;running=!finished;
      if(finished)cancelWait();else if(changed)wait(waitMs);
      enqueue(text);
    },
  };
}
