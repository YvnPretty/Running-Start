'use strict';
function raceApi(){
  const origin=String(window.RUNNING_RACE_API||'').replace(/\/$/,'');
  let member=null, busy=false, nextUpdate=0;
  async function request(path,method='GET',data,token){
    if(!origin)throw Error('Las carreras en línea todavía no están disponibles.');
    const headers={};
    if(data)headers['Content-Type']='application/json';
    if(token)headers.Authorization='Bearer '+token;
    const control=new AbortController(), timeout=setTimeout(()=>control.abort(),20000);
    try{
      const r=await fetch(origin+path,{method,headers,signal:control.signal,body:data?JSON.stringify(data):undefined,cache:'no-store'});
      const json=await r.json().catch(()=>({}));
      if(!r.ok)throw Object.assign(Error(json.error||'No se pudo conectar a la carrera.'),{status:r.status});
      return json;
    }catch(e){if(e.name==='AbortError')throw Error('El servidor está despertando. Intenta en unos segundos.');throw e}
    finally{clearTimeout(timeout)}
  }
  async function join(name,code,goal){
    const r=await request(code?'/rooms/'+encodeURIComponent(code)+'/join':'/rooms','POST',code?{name}:{name,goal});
    member={token:r.token,id:r.playerId,code:r.room.code};nextUpdate=0;
    return r.room;
  }
  async function sync(payload){
    if(!member||busy||(!payload?.force&&Date.now()<nextUpdate))return;
    const current=member;busy=true;nextUpdate=Date.now()+4000;
    try{
      const path='/rooms/'+encodeURIComponent(current.code);
      const r=payload?.state?await request(path+'/progress','POST',
        {state:payload.state,meters:payload.meters,seconds:payload.seconds},current.token):await request(path,'GET',undefined,current.token);
      return current===member?r.room:null;
    }finally{busy=false}
  }
  return {directory:()=>request('/rooms'),join,sync,leave:()=>{member=null},get member(){return member}};
}
