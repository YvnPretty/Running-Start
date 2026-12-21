'use strict';
const byId=id=>document.getElementById(id),key='running-walk-v2',ui=routeMap();
const {start,pause,finish,summary,clock,status,streets,stepLength,download,clear}=Object.fromEntries(
  ['start','pause','finish','summary','clock','status','streets','stepLength','download','clear'].map(id=>[id,byId(id)]));
let walk,saved,watch=null,token=0,wake=null,autoPaused=false;
try{
  saved=JSON.parse(localStorage.getItem(key));
  if(saved&&(!Array.isArray(saved.points)||!Number.isFinite(saved.seconds)||!Number.isFinite(saved.meters)))saved=null;
  stepLength.value=localStorage.getItem('running-step-cm')||70;
  streets.checked=localStorage.getItem('running-streets')!=='off';
}catch{}
const say=text=>{if(status.textContent!==text)status.textContent=text};
const distance=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(2)+' km';
function save(data){try{localStorage.setItem(key,JSON.stringify(data))}catch{say('No se pudo guardar en este navegador.')}}
function paused(){return walk&&!walk.finished&&!walk.active}
function render(){
  const open=walk&&!walk.finished, data=open?null:saved;
  start.hidden=!!open;pause.hidden=!open;finish.hidden=!open;
  pause.textContent=paused()?'Reanudar':'Pausar';
  clock.textContent=WalkSession.time(walk?walk.elapsed():saved?.seconds||0);
  summary.hidden=!data;
  ui.paint((walk?.data||saved)?.points||[]);
  if(!data)return;
  const steps=WalkSession.steps(data.meters,Number(stepLength.value));
  byId('distance').textContent=data.points.length?distance(data.meters):'—';
  byId('steps').textContent=steps===null?'—':'≈ '+steps.toLocaleString('es-MX');
  byId('duration').textContent=WalkSession.time(data.seconds);
  byId('quality').textContent=data.meters>0?'Pasos estimados con la distancia GPS y el largo de un paso.':'No hubo suficiente desplazamiento medible para estimar pasos.';
}
async function screenLock(id){
  try{
    const held=await navigator.wakeLock?.request('screen');
    if(!held)return;
    if(id!==token||!walk?.active){await held.release();return}
    wake=held;
  }catch{}
}
function stopCapture(){
  token++;
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;
  if(wake){wake.release().catch(()=>{});wake=null}
}
function beginCapture(){
  const id=++token;
  say('Buscando señal GPS…');
  try{
    watch=navigator.geolocation.watchPosition(p=>{
      if(id!==token||document.hidden||!walk?.active)return;
      const r=walk.accept(p);
      const labels={weak:'Señal débil · busca cielo abierto',anchor:'GPS listo',waiting:'GPS listo',moving:'Trazando recorrido',jump:'Lectura GPS descartada'};
      if(labels[r.state])say(labels[r.state]);
      if(r.point){ui.paint(walk.data.points);save(walk.snapshot())}
    },e=>{
      if(id!==token)return;
      if(e.code===1){stopCapture();walk.pause();say('Permite la ubicación en Safari o Chrome y toca Reanudar.');render()}
      else say('Sin señal GPS suficiente');
    },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    screenLock(id);
  }catch{stopCapture();walk.pause();say('No se pudo iniciar el GPS.');render()}
}
start.onclick=()=>{
  if(!window.isSecureContext||!navigator.geolocation){say('Abre la página por HTTPS en Safari o Chrome.');return}
  if(saved&&!confirm('¿Reemplazar la última caminata?'))return;
  walk=new WalkSession();walk.resume();ui.recenter();render();save(walk.snapshot());beginCapture();
};
pause.onclick=()=>{
  if(!walk||walk.finished)return;
  if(walk.active){stopCapture();walk.pause();save(walk.snapshot());say('En pausa')}
  else{autoPaused=false;walk.resume();beginCapture()}
  render();
};
finish.onclick=()=>{
  if(!walk||walk.finished)return;
  stopCapture();walk.finish();saved=walk.snapshot();say('Caminata finalizada');save(saved);render();
  summary.scrollIntoView({block:'nearest'});
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&walk?.active){autoPaused=true;stopCapture();walk.pause();save(walk.snapshot());say('En pausa')}
  else if(!document.hidden&&autoPaused&&paused()){autoPaused=false;walk.resume();beginCapture()}
  render();
});
window.addEventListener('pagehide',()=>{if(walk&&!walk.finished){stopCapture();walk.pause();save(walk.snapshot())}});
setInterval(()=>{
  if(walk?.active){clock.textContent=WalkSession.time(walk.elapsed());save(walk.snapshot())}
},1000);
streets.onchange=()=>{try{localStorage.setItem('running-streets',streets.checked?'on':'off')}catch{};render()};
stepLength.oninput=()=>{
  if(stepLength.validity.valid&&stepLength.value)try{localStorage.setItem('running-step-cm',stepLength.value)}catch{}
  render();
};
clear.onclick=()=>{
  if(!confirm('¿Borrar la última caminata?'))return;
  saved=null;walk=null;try{localStorage.removeItem(key)}catch{}
  say('Listo para iniciar');render();
};
download.onclick=()=>{
  if(!saved)return;
  const centimeters=Number(stepLength.value);
  const record={...saved,estimatedSteps:WalkSession.steps(saved.meters,centimeters),stepLengthCm:centimeters};
  const href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=href;a.download='running-start-caminata.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
};
if(saved)say(saved.endedAt?'Última caminata guardada':'Última caminata recuperada');
render();
