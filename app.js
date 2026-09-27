'use strict';
const $=id=>document.getElementById(id),KEY='running-start-v1';
let data={name:'',steps:0,meters:0,seconds:0,points:[],startedAt:null},active=false,watch=null,wake=null,clock=0,timer,base=null,armed=true,lastStep=0,lastMotion=0,previous=null,generation=0;
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&Array.isArray(s.points)&&['steps','meters','seconds'].every(k=>Number.isFinite(s[k]))){data=s;$('name').value=s.name||'';$('message').textContent='Última sesión recuperada. Descárgala antes de iniciar otra.'}}catch{}
const time=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
function save(){try{localStorage.setItem(KEY,JSON.stringify(data))}catch{$('message').textContent='Almacenamiento no disponible. Descarga tu registro antes de salir.'}}
function render(){$('steps').textContent=data.steps;$('distance').textContent=(data.meters/1000).toFixed(3);$('elapsed').textContent=time(data.seconds);$('download').disabled=!data.startedAt}
function distance(a,b){const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;return 12742000*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)))}
function draw(){if(!data.points.length)return;const first=data.points[0],xy=data.points.map(p=>[(p.lon-first.lon)*111320*Math.cos(first.lat*Math.PI/180),-(p.lat-first.lat)*111320]);let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const [x,y] of xy){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}const scale=Math.min(560/Math.max(20,maxX-minX),240/Math.max(20,maxY-minY)),coords=xy.map(([x,y])=>[320+(x-(minX+maxX)/2)*scale,160+(y-(minY+maxY)/2)*scale]),end=coords[coords.length-1];$('route').innerHTML=`<polyline points="${coords.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#608b24" stroke-width="4"/><circle cx="${coords[0][0]}" cy="${coords[0][1]}" r="7" fill="#6f823d"/><circle cx="${end[0]}" cy="${end[1]}" r="9" fill="#17212b" stroke="#c7ff4d" stroke-width="3"/>`}
const detector=new StepDetector();
let sensor=null,fallbackTimer=null,sampleCount=0,permissionGranted=false,sensorError='';
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent||'') || (/Mac/.test(navigator.platform||'') && navigator.maxTouchPoints>1);
const browserHint=isIOS?'Safari en tu iPhone':'Chrome en tu Android';
const permissionHint=isIOS?'Pulsa Activar movimiento y elige Permitir. Si no aparece el aviso, abre este enlace directamente en Safari.':'Permite Sensores de movimiento en los ajustes del sitio de Chrome y pulsa Activar movimiento.';
$('platformHelp').textContent=(isIOS?'iPhone / iPad: ':'Android / otros: ')+'abre el enlace directamente en '+browserHint+', fuera de ChatGPT. '+permissionHint;
function valid(v){return v&&[v.x,v.y,v.z].every(Number.isFinite)}
function acceptMotion(v,source){
 if(!active||document.hidden)return;
 const now=performance.now(),result=detector.sample(v,source,now,Number($('sensitivity').value));
 if(!result)return;
 lastMotion=now;sampleCount++;
 $('motionState').textContent='Sensor activo · '+(source==='linear'?'aceleración sin gravedad':'acelerómetro');
 $('sensorReadings').textContent=sampleCount+' lecturas · señal: '+result.signal.toFixed(2)+' m/s²';
 if(result.step){data.steps++;render()}
}
function motion(e){
 if(sensor)return;
 if(valid(e.accelerationIncludingGravity))acceptMotion(e.accelerationIncludingGravity,'gravity');
 else if(valid(e.acceleration))acceptMotion(e.acceleration,'linear');
}
function detachMotion(){window.removeEventListener('devicemotion',motion);clearTimeout(fallbackTimer);if(sensor){try{sensor.stop()}catch{}sensor=null}detector.reset()}
function attachMotion(){
 detachMotion();if(!permissionGranted||!active||document.hidden)return;
 detector.reset();lastMotion=performance.now();sensorError='';
 window.addEventListener('devicemotion',motion);
 $('motionState').textContent='Esperando lecturas del sensor…';
 const before=sampleCount;
 fallbackTimer=setTimeout(()=>{
   if(!active||document.hidden||sampleCount!==before)return;
   if(typeof Accelerometer==='undefined')return;
   try{sensor=new Accelerometer({frequency:30});sensor.addEventListener('reading',()=>{if(sensor)acceptMotion(sensor,'gravity')});sensor.addEventListener('error',e=>{sensorError=e.error?.name==='NotAllowedError'?'Permiso de movimiento denegado.':e.error?.name==='SecurityError'?'El navegador bloquea el acelerómetro.':'No se pudo leer el acelerómetro.';if(sensor){sensor.stop();sensor=null}$('motionState').textContent=sensorError;});sensor.start()}catch(e){sensor=null;sensorError=e.name==='SecurityError'?'El navegador bloquea el acelerómetro.':'Sensor alternativo no disponible.';}
 },3000);
}
async function enableMotion(){
 const g=generation;$('retryMotion').disabled=true;$('activateMotion').disabled=true;
 // This call must be made directly in the click handler, before any await or dialog.
 try{
  let allowed=false;
  if(typeof DeviceMotionEvent!=='undefined'){
   allowed=typeof DeviceMotionEvent.requestPermission==='function'?(await DeviceMotionEvent.requestPermission())==='granted':true;
  }else allowed=typeof Accelerometer!=='undefined';
  if(g!==generation)return;
  permissionGranted=allowed;
  if(allowed){
   if(active)attachMotion();else $('motionState').textContent='Permiso habilitado. Inicia el recorrido para comprobar las lecturas.';
   $('activateMotion').textContent='Movimiento habilitado';
   $('message').textContent=active?'Comprobando señales del sensor…':'Ahora pulsa Iniciar recorrido y permite la ubicación.';
  }else{
   detachMotion();$('activateMotion').textContent='1. Activar movimiento';
   $('motionState').textContent='Permiso denegado o sensor no compatible. '+permissionHint;
   $('message').textContent='No se activó el movimiento. '+permissionHint;
  }
 }catch(e){
  permissionGranted=false;detachMotion();$('activateMotion').textContent='1. Activar movimiento';
  $('motionState').textContent=e.name==='NotAllowedError'?'El navegador no autorizó el movimiento. Toca de nuevo Activar movimiento.':'No se pudo acceder al movimiento. Abre en '+browserHint+'.';
  $('message').textContent=permissionHint;
 }finally{
  $('activateMotion').disabled=false;$('retryMotion').disabled=!active;
 }
}
$('activateMotion').onclick=enableMotion;
$('retryMotion').onclick=enableMotion;
function position(pos){if(!active||document.hidden)return;const c=pos.coords;if(![c.latitude,c.longitude,c.accuracy,pos.timestamp].every(Number.isFinite))return;$('accuracy').textContent='±'+Math.round(c.accuracy)+' m';if(c.accuracy>30){$('gpsState').textContent='Señal imprecisa. Busca un espacio abierto.';return}const p={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,time:pos.timestamp};$('gpsState').textContent='Recibiendo ubicación real';if(previous){const dt=(p.time-previous.time)/1000;if(dt<=0)return;if(dt>30){previous=p;return}const d=distance(previous,p);if(d<Math.max(3,(p.accuracy+previous.accuracy)*.35))return;if(d/dt>10){$('gpsState').textContent='Salto de GPS descartado';return}data.meters+=d}previous=p;data.points.push(p);draw();render()}
function gps(){if(!navigator.geolocation){$('gpsState').textContent='GPS no disponible';return}try{watch=navigator.geolocation.watchPosition(position,e=>{$('gpsState').textContent=({1:'Permiso denegado. Habilita ubicación en los ajustes del sitio.',2:'Ubicación no disponible. Activa el GPS.',3:'Esperando señal GPS. Intenta al aire libre.'})[e.code]||'Error de ubicación'},{enableHighAccuracy:true,maximumAge:0,timeout:15000})}catch{$('gpsState').textContent='No se pudo activar el GPS'}}
async function lock(){try{if(!navigator.wakeLock)throw Error();const w=await navigator.wakeLock.request('screen');if(!active||document.hidden){await w.release();return}wake=w;$('screenState').textContent='Solicitud de pantalla encendida activa';w.addEventListener('release',()=>{$('screenState').textContent='Mantén la pantalla encendida manualmente'})}catch{$('screenState').textContent='Mantén la pantalla encendida manualmente'}}
function account(){const now=performance.now();if(active&&!document.hidden)data.seconds+=(now-clock)/1000;clock=now;render()}
async function start(){if(!isSecureContext){$('message').textContent='Abre la dirección HTTPS para usar los sensores.';return}if(active)return;if(!permissionGranted){$('message').textContent='Primero pulsa Activar movimiento y acepta el permiso. '+permissionHint;return}if(data.startedAt&&!confirm('¿Crear una sesión nueva? Descarga primero la anterior si quieres conservarla.'))return;const g=++generation;active=true;$('start').disabled=true;$('stop').disabled=false;$('name').disabled=true;data={name:$('name').value.trim()||'Participante',steps:0,meters:0,seconds:0,points:[],startedAt:new Date().toISOString()};base=null;previous=null;armed=true;lastStep=0;clock=lastMotion=performance.now();$('route').innerHTML='<text x="320" y="160" text-anchor="middle" fill="#637244">Esperando posiciones GPS…</text>';$('accuracy').textContent='—';$('state').textContent='REGISTRANDO';$('message').textContent='Camina con el teléfono en el bolsillo y compara tus pasos.';$('motionState').textContent='Esperando señales del sensor…';$('gpsState').textContent='Solicitando ubicación…';render();save();sampleCount=0;hidden=false;$('sensorReadings').textContent='0 lecturas · señal: —';attachMotion();gps();lock();timer=setInterval(()=>{account();if(permissionGranted&&!document.hidden&&performance.now()-lastMotion>6000){$('motionState').textContent=(sensorError?sensorError+' ':'')+'Sin lecturas. '+permissionHint;$('message').textContent='El celular no está enviando movimiento: no se pueden contar pasos. Abre en '+browserHint+' y pulsa Reactivar sensor después de revisar el permiso.';}save()},1000)}
function stop(){if(!active)return;account();active=false;generation++;clearInterval(timer);detachMotion();$('retryMotion').disabled=true;if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;if(wake){wake.release().catch(()=>{});wake=null}data.endedAt=new Date().toISOString();$('state').textContent='FINALIZADO';$('start').disabled=false;$('stop').disabled=true;$('name').disabled=false;$('motionState').textContent='Registro detenido';$('gpsState').textContent='Registro detenido';$('message').textContent='Sesión finalizada y guardada en este navegador.';save();render()}
let hidden=false;
document.addEventListener('visibilitychange',()=>{if(!active)return;if(document.hidden){if(!hidden)data.seconds+=(performance.now()-clock)/1000;hidden=true;detachMotion();if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;previous=null;base=null;$('state').textContent='PAUSADO';save()}else{hidden=false;clock=lastMotion=performance.now();previous=null;base=null;$('state').textContent='REGISTRANDO';$('message').textContent='Reanudado. Mientras la página estuvo oculta no se registraron pasos ni distancia.';attachMotion();gps();lock()}});
$('start').onclick=start;$('stop').onclick=stop;$('sensitivity').oninput=()=>$('thresholdLabel').textContent=$('sensitivity').value;
$('download').onclick=()=>{const record={...data,stepMethod:'Estimación experimental por aceleración, no podómetro nativo',distanceMethod:'GPS filtrado, metros'};const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='running-start-registro.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('clear').onclick=()=>{if(!confirm('¿Borrar el registro guardado en este navegador?'))return;stop();try{localStorage.removeItem(KEY)}catch{}data={name:'',steps:0,meters:0,seconds:0,points:[],startedAt:null};$('name').value='';$('route').innerHTML='';$('accuracy').textContent='—';$('state').textContent='SIN INICIAR';$('message').textContent='Registro borrado.';render()};window.addEventListener('pagehide',()=>{if(active)stop()});render();draw();
if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'read_activity_summary',description:'Read the step estimate, GPS distance and active duration shown on this device. Does not return coordinates or start sensors.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true},execute(input){if(!input||typeof input!=='object'||Object.keys(input).length)throw Error('Expected an empty object');return {active,estimatedSteps:data.steps,distanceMeters:data.meters,activeSeconds:data.seconds}}})).catch(()=>{})}catch{}}
