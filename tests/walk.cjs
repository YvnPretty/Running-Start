const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function api(){
 const c={performance:{now:()=>0}};
 vm.runInNewContext(fs.readFileSync('gps.js','utf8')+fs.readFileSync('session.js','utf8')+'\nthis.S=WalkSession;',c);
 return c.S;
}
test('cronómetro cuenta caminata, excluye pausas y no cambia tras terminar',()=>{
 const S=api();let t=0;const w=new S(()=>t);
 w.resume();t=4200;w.pause();t=15000;assert.equal(S.time(w.elapsed()),'00:00:04');
 w.resume();t=17000;w.finish();t=30000;assert.equal(S.time(w.elapsed()),'00:00:06');
});
test('pasos vienen de distancia y longitud elegida',()=>{
 const S=api();assert.equal(S.steps(105,70),150);assert.equal(S.steps(105,75),140);
 assert.equal(S.steps(0,70),null);assert.equal(S.steps(100,0),null);
});
test('no traza ni suma un puente GPS entre pausa y reanudación',()=>{
 const S=api();const w=new S();const at=(lon,t)=>w.accept({coords:{latitude:1,longitude:lon,accuracy:4},timestamp:t},t);
 w.resume();at(1,1000);at(1.00006,8000);const m=w.data.meters;assert(m>6);
 w.pause();assert.equal(at(1.004,10000).state,'paused');
 w.resume();at(1.005,13000);assert.equal(w.data.meters,m);
 assert.equal(S.segments(w.data.points).length,2);
});
test('GPS aproximado dibuja el inicio y filtra vaivén sin bloquear recorridos largos',()=>{
 const S=api();const w=new S();w.resume();
 const at=(lon,t,accuracy)=>w.accept({coords:{latitude:1,longitude:lon,accuracy},timestamp:t},t);
 assert.equal(at(1,1000,50).state,'anchor');
 assert.equal(at(1.0001,12000,50).state,'waiting');
 assert.equal(w.data.meters,0);
 assert.equal(at(1.00075,25000,52).state,'moving');
 assert.equal(w.data.coarse,true);
 assert.equal(at(1.00076,26000,180).state,'weak');
});
test('obtener un primer GPS más preciso no suma un salto ficticio',()=>{
 const S=api();const w=new S();w.resume();
 const at=(lon,t,accuracy)=>w.accept({coords:{latitude:1,longitude:lon,accuracy},timestamp:t},t);
 at(1,1000,55);assert.equal(at(1.0003,4000,8).state,'anchor');
 assert.equal(w.data.meters,0);assert.equal(S.segments(w.data.points).length,2);
});
test('traza desplazamiento corto aunque todavía no permita calcular distancia',()=>{
 const S=api(),w=new S();w.resume();
 const at=(lon,t)=>w.accept({coords:{latitude:1,longitude:lon,accuracy:28},timestamp:t},t);
 at(1,1000);assert.equal(at(1.00009,9000).traceAdded,true);
 assert.equal(w.data.meters,0);assert.equal(w.data.trace.length,2);
 assert.equal(at(1.00009,9000).state,'duplicate');assert.equal(w.data.fixes,2);
});
test('trazo no une pausas, no camina con ruido estacionario ni salta de ubicación',()=>{
 const S=api(),w=new S();w.resume();
 const at=(lon,t)=>w.accept({coords:{latitude:1,longitude:lon,accuracy:28},timestamp:t},t);
 at(1,1000);assert.equal(at(1.00001,2000).traceAdded,false);
 assert.equal(at(1.01,3000).traceAdded,false);
 w.pause();w.resume();at(1.01,4000);
 assert.equal(S.segments(w.data.trace).length,2);assert.equal(w.data.meters,0);
});
test('varias lecturas coherentes suman un recorrido corto como aproximado',()=>{
 const S=api(),w=new S();w.resume();
 const at=(lon,t)=>w.accept({coords:{latitude:1,longitude:lon,accuracy:20},timestamp:t},t);
 at(1,1000);at(1.000035,3000);at(1.00007,5000);
 assert.equal(w.data.meters,0);
 assert.equal(at(1.000105,7000).state,'moving');
 assert.equal(Math.round(w.data.meters),12);assert.equal(w.data.coarse,true);
});
test('regresar al origen y cambiar de dirección no confirma avance corto',()=>{
 const S=api(),w=new S();w.resume();
 const at=(lat,lon,t)=>w.accept({coords:{latitude:lat,longitude:lon,accuracy:20},timestamp:t},t);
 at(1,1,1000);at(1,1.00004,3000);at(1,1,5000);
 at(1.00004,1,7000);at(1,1,9000);at(1,0.99996,11000);
 assert.equal(w.data.meters,0);
});
