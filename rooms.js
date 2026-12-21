'use strict';
function raceApi(){
  const origin=String(window.RUNNING_RACE_API||'').replace(/\/$/,'');
  const key='running-race-places';
  const aliasKey=name=>name.normalize('NFKC').trim().replace(/ +/g,' ').toLowerCase();
  let member=null, busy=false, nextUpdate=0;
  function places(){
    try{
      const list=JSON.parse(localStorage.getItem(key));
      return Array.isArray(list)?list.filter(p=>p&&typeof p.name==='string'&&typeof p.code==='string'&&typeof p.token==='string'):[];
    }catch{return []}
  }
  function write(list){try{localStorage.setItem(key,JSON.stringify(list.slice(0,8)))}catch{}}
  function remember(p){write([p,...places().filter(q=>q.code!==p.code||aliasKey(q.name)!==aliasKey(p.name))])}
  function forget(p){write(places().filter(q=>q.token!==p.token))}
  async function recover(name,code='',allowFinished=false){
    const candidates=places().filter(p=>aliasKey(p.name)===aliasKey(name)&&(!code||p.code===code));
    for(const p of candidates){
      try{
        const r=await request('/rooms/'+encodeURIComponent(p.code),'GET',undefined,p.token);
        const player=r.room.players.find(x=>x.id===p.id);
        if(!player){forget(p);continue}
        if(player.state==='finished'&&!allowFinished)continue;
        member=p;nextUpdate=0;remember(p);return r.room;
      }catch(e){if([401,404,410].includes(e.status)){forget(p);continue}throw e}
    }
    return null;
  }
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
    const previous=await recover(name,code,Boolean(code));
    if(previous)return previous;
    const r=await request(code?'/rooms/'+encodeURIComponent(code)+'/join':'/rooms','POST',code?{name}:{name,goal});
    member={name,token:r.token,id:r.playerId,code:r.room.code};remember(member);nextUpdate=0;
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
  return {directory:()=>request('/rooms'),join,recover,sync,leave:()=>{member=null},get member(){return member}};
}
