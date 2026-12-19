// Port는 끊어진 뒤 재사용할 수 없다. 필요할 때 재연결하고 마지막 탭 바인딩을 다시 보낸다.
export function createPanelConnection(runtime,onMessage){
  let port=null,binding=null,closed=false;
  const connect=()=>{
    if(closed)return null;if(port)return port;
    try{
      const next=runtime.connect({name:'panel'});port=next;
      next.onMessage.addListener(message=>{if(port===next&&!closed)onMessage(message);});
      next.onDisconnect.addListener(()=>{void runtime.lastError;if(port===next)port=null;});
      return next;
    }catch{return null;}
  };
  const send=()=>{
    for(let attempt=0;attempt<2;attempt++){
      const target=connect();if(!target)return false;
      try{if(binding)target.postMessage(binding);return true;}
      catch{if(port===target)port=null;try{target.disconnect();}catch{}}
    }
    return false;
  };
  return {bind(value){binding=value;return send();},close(){closed=true;const previous=port;port=null;try{previous?.disconnect();}catch{}}};
}
