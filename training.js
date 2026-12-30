'use strict';
function raceMetrics(meters,seconds,goal){
  const pace=meters>=10 && seconds>0 ? Math.round(seconds*1000/meters) : null;
  return {
    distance:meters<1000?Math.floor(meters)+' m':(meters/1000).toFixed(2)+' km',
    pace:pace===null?'—':Math.floor(pace/60)+':'+String(pace%60).padStart(2,'0'),
    progress:goal?Math.min(100,Math.floor(100*meters/goal)):null
  };
}

function meterPanel(host){
  host.className='training';
  host.innerHTML=`<dl><div><dt>Distancia</dt><dd></dd></div>
    <div><dt>Ritmo · min/km</dt><dd></dd></div>
    <div><dt>Meta</dt><dd></dd></div></dl>
    <progress max="100" aria-label="Avance hacia la meta"></progress>`;
  const [distance,pace,target]=host.querySelectorAll('dd');
  const bar=host.querySelector('progress');
  return (meters,seconds,goal)=>{
    const info=raceMetrics(meters,seconds,goal);
    distance.textContent=info.distance;
    pace.textContent=info.pace;
    target.textContent=goal?(info.progress===100?'¡Meta!':info.progress+' %'):'Libre';
    bar.hidden=!goal;
    bar.value=info.progress??0;
  };
}

if(typeof document!=='undefined'){
  const get=id=>document.getElementById(id);
  const dialog=get('demo'),toggle=get('toggleDemo'),lap=get('lap');
  const stats=meterPanel(get('demoStats')),length=lap.getTotalLength();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let elapsed=0,started=null,frame;
  function draw(){
    const t=Math.min(15,elapsed+(started===null?0:(performance.now()-started)/1000));
    const meters=100*t/15;
    const point=lap.getPointAtLength(length*t/15);
    lap.setAttribute('stroke-dasharray',meters+' 101');
    get('runner').setAttribute('cx',point.x);
    get('runner').setAttribute('cy',point.y);
    get('demoClock').textContent=WalkSession.time(t);
    stats(meters,t,100);
    if(t>=15){started=null;elapsed=15}
    get('demoTitle').textContent=t>=15?'¡Meta alcanzada!':started===null?'En pausa':'Carrera de prueba';
    toggle.textContent=t>=15?'Repetir':started===null?'Reanudar':'Pausar';
    if(started!==null)frame=setTimeout(draw,reduced.matches?1000:40);
  }
  function restart(){
    clearTimeout(frame);elapsed=0;started=performance.now();draw();
  }
  function pauseDemo(){
    if(started===null)return;
    elapsed+=(performance.now()-started)/1000;
    started=null;clearTimeout(frame);draw();
  }
  get('tryDemo').onclick=()=>{dialog.showModal();restart()};
  get('exitDemo').onclick=()=>dialog.close();
  dialog.onclose=()=>{clearTimeout(frame);started=null};
  get('resetDemo').onclick=restart;
  toggle.onclick=()=>{
    if(elapsed>=15)restart();
    else if(started!==null)pauseDemo();
    else{started=performance.now();draw()}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseDemo()});
}
