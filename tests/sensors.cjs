const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const detectorSource=fs.readFileSync('motion.js','utf8');
const gpsSource=fs.readFileSync('gps.js','utf8');
function detector(){const c=vm.createContext({});vm.runInContext(detectorSource+';this.Detector=StepDetector',c);return new c.Detector()}
for(const hz of [20,30,60])test(`walking pulses at ${hz}Hz`,()=>{const d=detector();let steps=0;for(let i=0;i<hz*11;i++){const t=i/hz,signal=t<1?0:2*Math.sin((t-1)*Math.PI*4);steps+=d.sample({x:0,y:0,z:9.81+signal},'gravity',t*1000,1).steps}assert.equal(steps,20)});
test('stationary readings never create steps',()=>{const d=detector();let n=0;for(let i=0;i<1000;i++)n+=d.sample({x:0,y:0,z:9.81+.03*Math.sin(i)},'gravity',i*20,1).step;assert.equal(n,0)});
test('linear-only readings can count',()=>{const d=detector();let n=0;for(let i=0;i<500;i++){const pulse=i%25===5?2:0;n+=d.sample({x:pulse,y:0,z:0},'linear',i*20,1).steps}assert.equal(n,20)});
test('null readings are not treated as zero or steps',()=>{const d=detector();assert.equal(d.sample({x:null,y:null,z:null},'gravity',0,1),null)});
function app(){let now=0;const el={},events={},stored=new Map(),timeouts=[];const c={document:{hidden:false,getElementById:id=>el[id]??={value:id==='sensitivity'?'1':'',textContent:'',innerHTML:''},addEventListener:(n,f)=>events[n]=f},window:{addEventListener:(n,f)=>events[n]=f,removeEventListener:n=>delete events[n]},navigator:{geolocation:{watchPosition:cb=>{c.positionCallback=cb;return 1},clearWatch:()=>{c.gpsStopped=true}}},localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},performance:{now:()=>now},isSecureContext:true,confirm:()=>true,DeviceMotionEvent:function(){},setInterval:f=>{c.interval=f;return 1},clearInterval:()=>{},setTimeout:f=>{timeouts.push(f);return timeouts.length},clearTimeout:()=>{},Blob,URL};vm.createContext(c);vm.runInContext(detectorSource+'\n'+gpsSource+'\n'+fs.readFileSync('app.js','utf8'),c);return {c,el,events,stored,timeouts,advance:n=>now+=n}}
test('app accepts linear fallback and stops capture',async()=>{const a=app();await a.el.activateMotion.onclick();await a.el.start.onclick();for(let i=0;i<100;i++){a.advance(50);a.events.devicemotion({accelerationIncludingGravity:null,acceleration:{x:i%10===5?2:0,y:0,z:0}})}assert.equal(a.el.steps.textContent,10);assert.match(a.el.sensorReadings.textContent,/100 lecturas/);a.el.stop.onclick();assert.equal(a.events.devicemotion,undefined);assert(a.c.gpsStopped);assert(a.stored.size)});
test('denied permission does not attach sensors; retry can grant',async()=>{const a=app();a.c.DeviceMotionEvent.requestPermission=async()=> 'denied';await a.el.activateMotion.onclick();await a.el.start.onclick();assert.equal(a.events.devicemotion,undefined);assert.match(a.el.motionState.textContent,/denegado/);a.c.DeviceMotionEvent.requestPermission=async()=> 'granted';await a.el.activateMotion.onclick();await a.el.start.onclick();assert.equal(typeof a.events.devicemotion,'function')});
test('missing readings are reported, not fabricated',async()=>{const a=app();await a.el.activateMotion.onclick();await a.el.start.onclick();a.advance(7000);a.c.interval();assert.equal(a.el.steps.textContent,0);assert.match(a.el.motionState.textContent,/Sin lecturas/)});
test('hidden page detaches sensors and resumes without bridging GPS',async()=>{const a=app();await a.el.activateMotion.onclick();await a.el.start.onclick();a.c.document.hidden=true;a.events.visibilitychange();assert.equal(a.events.devicemotion,undefined);a.c.document.hidden=false;a.events.visibilitychange();assert.equal(typeof a.events.devicemotion,'function');assert.equal(a.el.steps.textContent,0)});
test('iOS permission requested immediately on the activation click',async()=>{const a=app();let called=false;a.c.DeviceMotionEvent.requestPermission=()=>{called=true;return Promise.resolve('granted')};const pending=a.el.activateMotion.onclick();assert(called);assert.equal(a.events.devicemotion,undefined);await pending;await a.el.start.onclick();assert.equal(typeof a.events.devicemotion,'function');assert.equal(a.el.steps.textContent,0)});
test('iOS rejected permission displays recovery without starting a session',async()=>{const a=app();a.c.DeviceMotionEvent.requestPermission=()=>Promise.reject(Object.assign(new Error(),{name:'NotAllowedError'}));await a.el.activateMotion.onclick();await a.el.start.onclick();assert.equal(a.events.devicemotion,undefined);assert.match(a.el.motionState.textContent,/no autorizó/);assert.equal(a.stored.size,0)});
test('Android without requestPermission uses supported events',async()=>{const a=app();assert.equal(a.c.DeviceMotionEvent.requestPermission,undefined);await a.el.activateMotion.onclick();await a.el.start.onclick();assert.equal(typeof a.events.devicemotion,'function')});

test('isolated shakes do not add steps',()=>{
 const d=detector();let steps=0;
 for(let i=0;i<250;i++) steps+=d.sample({x:i===15||i===120?3:0,y:0,z:0},'linear',i*20,1).steps;
 assert.equal(steps,0);
});
test('GPS-only works without permission to read motion',async()=>{
 const a=app();await a.el.gpsOnly.onclick();
 assert.equal(a.el.steps.textContent,'—');assert.equal(typeof a.c.positionCallback,'function');
 const time=Date.now()-12000;
 a.c.positionCallback({coords:{latitude:0,longitude:0,accuracy:4},timestamp:time});
 a.c.positionCallback({coords:{latitude:0,longitude:0.00008,accuracy:4},timestamp:time+8000});
 assert.equal(a.el.distance.textContent,'0.009');
 a.el.stop.onclick();assert.equal(a.events.devicemotion,undefined);
 assert.equal(JSON.parse([...a.stored.values()][0]).points.length,2);
});
test('GPS filters drift and jumps and does not bridge gaps',()=>{
 const c=vm.createContext({});vm.runInContext(gpsSource+';this.Filter=RouteFilter',c);
 const f=new c.Filter();
 function sample(lon,time,accuracy=8){return f.sample({lat:0,lon,time,accuracy},time)}
 assert.equal(sample(0,0).state,'anchor');
 assert.equal(sample(.00003,3000).state,'waiting');
 assert.equal(sample(.03,4000).state,'jump');
 assert.equal(sample(.0001,9000).state,'moving');
 assert.equal(sample(.00011,11000,70).state,'weak');
 assert.equal(sample(.001,45000).point.break,true);
});
