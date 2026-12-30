'use strict';
const byId=id=>document.getElementById(id),key='running-walk-v2',ui=routeMap(),race=setupRaceLobby();
const {start,pause,finish,summary,clock,status,streets,stepLength,download,clear}=Object.fromEntries(
  ['start','pause','finish','summary','clock','status','streets','stepLength','download','clear'].map(id=>[id,byId(id)]));
let walk,saved,watch=null,token=0,wake=null,autoPaused=false,focusMap=false,lastFixAt=0,watchStarted=0,retried=false,pullAt=0,pullBusy=false;
let gate=false,countdown=null,goTimer=null,readyFix=null;
try{
  saved=JSON.parse(localStorage.getItem(key));
  if(saved&&(!Array.isArray(saved.points)||!Number.isFinite(saved.seconds)||!Number.isFinite(saved.meters)))saved=null;
  stepLength.value=localStorage.getItem('running-step-cm')||70;
  streets.checked=localStorage.getItem('running-streets')!=='off';
}catch{}
const say=text=>{if(status.textContent!==text)status.textContent=text};
const distance=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(2)+' km';
const raceClock=()=>gate?0:(walk?walk.elapsed():saved?.seconds||0);
function resetCountdown(){
  if(countdown!==null)clearInterval(countdown);
  clearTimeout(goTimer);countdown=null;readyFix=null;byId('raceCountdown').hidden=true;
}
function arm(p){
  readyFix=p;
  if(countdown!==null)return;
  const label=byId('raceCountdown');let n=3;
  label.textContent=n;label.hidden=false;
  countdown=setInterval(()=>{
    if(!walk?.active||document.hidden){resetCountdown();return}
    if(--n>0){label.textContent=n;return}
    const anchor=readyFix;
    resetCountdown();gate=false;
    walk.pause();walk.data.seconds=0;walk.data.startedAt=new Date().toISOString();walk.resume();
    if(anchor)walk.accept(anchor);
    redraw(walk.data);save(walk.snapshot());
    say('Carrera en curso');race.progress('running',0,0);
    label.textContent='¡YA!';label.hidden=false;
    goTimer=setTimeout(()=>{label.hidden=true},700);render();
  },1000);
}
function save(data){try{localStorage.setItem(key,JSON.stringify(data))}catch{say('No se pudo guardar en este navegador.')}}
function paused(){return walk&&!walk.finished&&!walk.active}
function redraw(data){
  ui.paint(data?.points||[],data?.trace||[]);
}
function syncMapView(open){
  const full=Boolean(open&&focusMap);
  const mapCard=byId('mapCard'), actions=byId('walkControls'), mapSize=byId('mapSize');
  mapSize.hidden=!open;
  mapSize.textContent=full?'Reducir mapa':'Ampliar mapa';
  mapSize.setAttribute('aria-pressed',String(full));
  if(full===document.body.classList.contains('immersive'))return;
  document.body.classList.toggle('immersive',full);
  (full?mapCard:byId('controlsHome')).append(actions);
  window.requestAnimationFrame(()=>ui.resize());
}
byId('mapSize').onclick=()=>{focusMap=!focusMap;syncMapView(walk&&!walk.finished)};
const updateStats=meterPanel(byId('liveStats'));
function showStats(){
  const active=walk&&!walk.finished;
  byId('liveStats').hidden=!active;
  byId('backLobby').disabled=byId('leaveRoom').disabled=Boolean(active);
  if(active)updateStats(walk.data.meters,raceClock(),walk.data.goal);
}
function render(){
  const open=walk&&!walk.finished, data=open?null:saved;
  start.hidden=!!open;start.disabled=!race.readyToStart();pause.hidden=!open;finish.hidden=!open;
  pause.textContent=paused()?'Reanudar':'Pausar';
  clock.textContent=WalkSession.time(raceClock());
  showStats();
  finish.textContent=gate?'Cancelar':'Finalizar';
  summary.hidden=!data;
  syncMapView(open);
  redraw(walk?.data||saved);
  if(!data)return;
  const target=data.goal||0;
  byId('raceResult').hidden=!data.racer;
  byId('raceResult').textContent=data.racer?(target?(data.meters>=target?'Meta alcanzada':'Meta pendiente')+' · '+distance(target):'Carrera libre completada')+' · '+data.racer:'';
  const steps=WalkSession.steps(data.meters,Number(stepLength.value));
  byId('distance').textContent=data.meters>0?(data.coarse?'≈ ':'')+distance(data.meters):'—';
  byId('steps').textContent=steps===null?'—':'≈ '+steps.toLocaleString('es-MX');
  byId('duration').textContent=WalkSession.time(data.seconds);
  byId('quality').textContent=data.meters>0?(data.coarse?'La distancia y los pasos son aproximados: parte del recorrido se estimó con varias lecturas GPS.':'Pasos estimados con la distancia GPS y el largo de un paso.'):(data.fixes>0||data.points.length?'Hubo ubicación, pero no se pudo confirmar distancia ni calcular pasos.':'No se obtuvo una ubicación válida. Revisa el permiso y activa Ubicación precisa.');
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
  token++;resetCountdown();
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;pullBusy=false;
  if(wake){wake.release().catch(()=>{});wake=null}
}
const gpsOptions={enableHighAccuracy:true,maximumAge:0,timeout:15000};
function onPosition(p,id){
  if(id!==token||document.hidden||!walk?.active)return;
  if(gate){
    const valid=[p.coords.latitude,p.coords.longitude,p.coords.accuracy,p.timestamp].every(Number.isFinite)&&
      p.coords.accuracy>0&&Date.now()-p.timestamp<=15000&&p.timestamp-Date.now()<=5000;
    if(valid){
      lastFixAt=Date.now();ui.position(p.coords);
      if(p.coords.accuracy<=65){say('GPS listo · prepárate');arm(p)}
      else say('Señal GPS débil · buscando una salida precisa');
    }
    return;
  }
  const r=walk.accept(p);
  if(r.state==='stale'||r.state==='duplicate')return;
  lastFixAt=Date.now();
  ui.position(p.coords);
  const accuracy=' (±'+Math.round(p.coords.accuracy)+' m)';
  const visible=walk.data.trace.some((point,index)=>index>0&&!point.break);
  const labels={weak:'Ubicación aproximada',anchor:'Ubicación lista',waiting:'Esperando desplazamiento',moving:'Trazando recorrido',jump:'Lectura irregular'};
  const label=visible&&r.state!=='moving'?(walk.data.meters>0?'Trazando recorrido':'Trazo aproximado · distancia sin confirmar'):labels[r.state];
  if(label)say(label+accuracy);
  if(r.point||r.traceAdded){redraw(walk.data);save(walk.snapshot())}
}
function refreshPosition(){
  const id=token;pullBusy=true;pullAt=Date.now();
  try{navigator.geolocation.getCurrentPosition(p=>{
    if(id===token)pullBusy=false;
    onPosition(p,id);
  },()=>{if(id===token)pullBusy=false},{...gpsOptions,timeout:8000})}
  catch{pullBusy=false}
}
function beginCapture(restart=false){
  const id=++token;
  watchStarted=Date.now();lastFixAt=0;pullAt=0;if(!restart)retried=false;
  say(restart?'Reconectando GPS…':'Buscando señal GPS…');
  try{
    watch=navigator.geolocation.watchPosition(p=>onPosition(p,id),e=>{
      if(id!==token)return;
      if(e.code===1){stopCapture();walk.pause();say('Ubicación bloqueada · permítela para este sitio y toca Reanudar.');render()}
      else say('GPS sin respuesta · mantén el navegador abierto y sal a un lugar despejado.');
    },gpsOptions);
    screenLock(id);
  }catch{stopCapture();walk.pause();say('No se pudo iniciar el GPS.');render()}
}
start.onclick=()=>{
  if(!window.isSecureContext||!navigator.geolocation){say('Abre la página por HTTPS en Safari o Chrome.');return}
  if(!race.readyToStart())return;
  if(saved&&!confirm('¿Reemplazar la última carrera?'))return;
  ui.clearFix();focusMap=true;gate=true;walk=new WalkSession();
  walk.data.goal=race.goal();walk.data.racer=race.name();
  const place=race.place();if(place){walk.data.roomCode=place.code;walk.data.playerId=place.id}
  walk.resume();ui.recenter();render();beginCapture();
};
pause.onclick=()=>{
  if(!walk||walk.finished)return;
  if(walk.active){stopCapture();walk.pause();if(!gate)save(walk.snapshot());say('En pausa')}
  else{autoPaused=false;walk.resume();beginCapture()}
  render();
};
finish.onclick=()=>{
  if(!walk||walk.finished)return;
  stopCapture();ui.clearFix();
  if(gate){gate=false;walk=null;say('Salida cancelada');render();return}
  walk.finish();saved=walk.snapshot();
  race.progress('finished',saved.meters,saved.seconds);say(saved.meters>0?'Carrera finalizada':'Carrera sin distancia medible');save(saved);render();
  summary.scrollIntoView({block:'nearest'});
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&walk?.active){autoPaused=true;stopCapture();walk.pause();if(!gate)save(walk.snapshot());say('En pausa')}
  else if(!document.hidden&&autoPaused&&paused()){autoPaused=false;walk.resume();beginCapture()}
  render();
});
window.addEventListener('pagehide',()=>{if(walk&&!walk.finished){stopCapture();walk.pause();if(!gate)save(walk.snapshot())}});
setInterval(()=>{
  if(walk?.active){
    clock.textContent=WalkSession.time(raceClock());
    showStats();
    if(!gate){save(walk.snapshot());race.progress('running',walk.data.meters,walk.elapsed())}
    const gap=Date.now()-(lastFixAt||watchStarted);
    if(lastFixAt&&gap>6000&&!pullBusy&&Date.now()-pullAt>6500)refreshPosition();
    if(!retried&&gap>20000&&!pullBusy){retried=true;stopCapture();beginCapture(true)}
    else if(gap>14000)say(lastFixAt?'GPS no está enviando más puntos · mantén la página visible.':'Esperando ubicación · habilita Ubicación precisa.');
  }
},1000);
streets.onchange=()=>{try{localStorage.setItem('running-streets',streets.checked?'on':'off')}catch{};render()};
stepLength.oninput=()=>{
  if(stepLength.validity.valid&&stepLength.value)try{localStorage.setItem('running-step-cm',stepLength.value)}catch{}
  render();
};
clear.onclick=()=>{
  if(!confirm('¿Borrar la última carrera?'))return;
  saved=null;walk=null;ui.clearFix();try{localStorage.removeItem(key)}catch{}
  say('Listo para iniciar');render();
};
download.onclick=()=>{
  if(!saved)return;
  const centimeters=Number(stepLength.value);
  const record={...saved,estimatedSteps:WalkSession.steps(saved.meters,centimeters),stepLengthCm:centimeters};
  const href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=href;a.download='running-start-caminata.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
};
window.addEventListener('raceview',()=>{
  const place=race.place();
  if(!walk&&place?.state==='running'&&saved&&!saved.endedAt&&saved.roomCode===place.code&&saved.playerId===place.id){
    walk=new WalkSession();walk.data={...saved,trace:saved.trace||[],fixes:saved.fixes||0};
    focusMap=true;say('Carrera recuperada · toca Reanudar');
  }
  render();requestAnimationFrame(()=>ui.resize());
});
if(saved)say(saved.endedAt?'Última carrera guardada':'Última carrera recuperada');
render();
