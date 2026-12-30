'use strict';
function setupRaceLobby(){
  const $=id=>document.getElementById(id),api=raceApi();
  const entry=$('entry'),login=$('login'),lobby=$('raceLobby'),panel=$('roomPanel');
  const map=$('mapCard'),controls=$('controlsHome'),goal=()=>Number($('raceGoal').querySelector(':checked').value);
  const state=$('roomsState'),list=$('roomsList'),live=$('raceLive'),board=$('raceBoard');
  let name='',mode='',room=null,listing=false,joining=false,soloGoal=0,pending=null;
  const format=n=>n===0?'Libre':n===1000?'1 km':n+' m';
  function setJoining(value){
    joining=value;
    for(const id of ['changeRacer','soloRace','createRoom','raceGoal'])$(id).disabled=value;
    for(const button of list.querySelectorAll('button'))button.disabled=value;
  }
  function show(modeValue){
    mode=modeValue;
    const ready=mode==='solo'||mode==='room';
    lobby.hidden=mode!=='lobby';panel.hidden=mode!=='room';
    map.hidden=!ready;controls.hidden=!ready;$('backLobby').hidden=mode!=='solo';
    $('summary').classList.toggle('race-hidden',!ready);
    window.dispatchEvent(new Event('raceview'));
  }
  function showRoom(current){
    if(!current)return;
    room=current;
    $('roomCode').textContent='META · '+format(room.goal);
    $('roomState').textContent=room.players.length+' '+(room.players.length===1?'corredor':'corredores')+' en la sala';
    live.textContent=format(room.goal)+' · '+room.players.length+' en carrera';
    live.hidden=false;board.replaceChildren();
    window.dispatchEvent(new Event('raceview'));
    const runners=[...room.players].sort((a,b)=>b.meters-a.meters||a.seconds-b.seconds);
    for(const p of runners){
      const row=document.createElement('li'),alias=document.createElement('strong'),score=document.createElement('span');
      alias.textContent=p.name+(p.id===api.member?.id?' (tú)':'');
      const label={ready:'Listo',running:'En carrera',finished:'Finalizó'}[p.state]||'Listo';
      score.textContent=label+(p.state==='finished'?' · '+Math.round(p.meters)+' m · '+WalkSession.time(p.seconds):'');
      row.append(alias,score);board.append(row);
    }
  }
  async function directory(){
    if(mode!=='lobby'||listing||joining||document.hidden)return;
    listing=true;
    try {
      const data=await api.directory();if(mode!=='lobby'||joining)return;
      list.replaceChildren();state.textContent=data.rooms.length?'Al unirte, corres con la meta de la sala.':'Sin salas activas. Puedes crear la primera.';
      for(const r of data.rooms){
        const row=document.createElement('li'),info=document.createElement('span'),button=document.createElement('button');
        info.textContent=format(r.goal)+' · '+r.count+' '+(r.count===1?'corredor':'corredores')+(r.running?' · En curso':' · Por iniciar');
        button.type='button';button.textContent='Unirme';button.onclick=()=>join(r.code);
        row.append(info,button);list.append(row);
      }
    }catch(e){
      if(mode==='lobby'&&!joining)state.textContent='Sin conexión a las salas. Puedes correr solo mientras reintentamos.';
    }finally{listing=false}
  }
  async function join(code){
    if(joining)return;
    setJoining(true);state.textContent=code?'Uniéndote a la carrera…':'Abriendo la carrera…';
    try{const r=await api.join(name,code,goal());show('room');showRoom(r)}
    catch(e){state.textContent=e.message}
    finally{setJoining(false)}
  }
  const field=$('racerName'),enter=$('enterRace');
  const savedName=()=>{try{return localStorage.getItem('running-racer')||''}catch{return ''}};
  field.value=savedName();
  function entryLabel(){enter.textContent=savedName()&&field.value.trim()===savedName()?'Continuar como '+savedName():'Entrar con alias'}
  entryLabel();field.oninput=()=>{field.setCustomValidity('');entryLabel()};
  login.onsubmit=async e=>{
    e.preventDefault();
    if(joining)return;
    name=field.value.normalize('NFC').trim().replace(/ +/g,' ');
    if(name.length<2||name.length>24||!/^[\p{L}\p{M}\p{N} ._'’-]+$/u.test(name)){
      field.setCustomValidity('Usa de 2 a 24 letras, números o espacios.');field.reportValidity();return;
    }
    try{localStorage.setItem('running-racer',name)}catch{}
    entryLabel();$('racer').textContent=name;entry.hidden=true;show('lobby');
    setJoining(true);state.textContent='Buscando tu carrera…';
    try{
      const previous=await api.recover(name);
      if(previous){show('room');showRoom(previous);return}
    }catch(e){state.textContent=e.message}
    finally{setJoining(false)}
    directory();
  };
  $('changeRacer').onclick=()=>{show('entry');entry.hidden=false;$('racerName').focus()};
  $('createRoom').onclick=()=>join('');
  $('soloRace').onclick=()=>{if(joining)return;soloGoal=goal();live.textContent='Carrera individual · '+format(soloGoal);live.hidden=false;show('solo')};
  $('leaveRoom').onclick=()=>{api.leave();room=null;pending=null;live.hidden=true;show('lobby');directory()};
  $('backLobby').onclick=()=>{live.hidden=true;show('lobby');directory()};
  $('boot').hidden=true;login.hidden=false;show('entry');
  async function poll(){
    if(document.hidden)return;
    if(mode==='lobby'){await directory();return}
    if(mode!=='room')return;
    const desired=pending;
    try{
      const current=await api.sync(desired);
      if(current){if(desired?.state==='finished'&&pending===desired)pending=null;showRoom(current)}
    }catch(e){
      if(mode==='room')$('roomState').textContent=e.message;
      if([401,404,410].includes(e.status)){api.leave();pending=null;$('roomState').textContent='La sala cerró. Tu resultado individual sigue en este navegador.'}
    }
  }
  setInterval(poll,4500);
  return {goal:()=>room?.goal??soloGoal, name:()=>name, joined:()=>mode==='room'&&!!api.member,
    place:()=>mode==='room'&&api.member?{code:api.member.code,id:api.member.id,state:room?.players.find(p=>p.id===api.member.id)?.state}:null,
    progress:(s,meters,seconds)=>{if(mode==='room'&&api.member){pending={state:s,meters,seconds,force:s==='finished'};poll()}},
    readyToStart:()=>mode==='solo'||(mode==='room'&&!!api.member&&room?.players.some(p=>p.id===api.member.id&&p.state==='ready'))};
}
