const test=require('node:test'),assert=require('node:assert/strict');
const metrics=require('node:vm').runInNewContext(require('node:fs').readFileSync('training.js','utf8')+';raceMetrics');
test('el ritmo requiere diez metros y tiempo activo',()=>{
  assert.equal(metrics(9,2,0).pace,'—');
  assert.equal(metrics(20,0,0).pace,'—');
  assert.equal(metrics(400,122,0).pace,'5:05');
  assert.equal(metrics(1000,359.9,0).pace,'6:00');
});
test('la meta no se anticipa ni supera el cien por ciento',()=>{
  assert.equal(metrics(0,0,0).progress,null);
  assert.equal(metrics(99.9,15,100).progress,99);
  assert.equal(metrics(99.9,15,100).distance,'99 m');
  assert.equal(metrics(100,15,100).progress,100);
  assert.equal(metrics(1100,500,1000).progress,100);
});
