const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Field=vm.runInNewContext(fs.readFileSync('sport-physics.js','utf8')+';SportField;');
test('decorative lanes bounce rather than overlap',()=>{
 const field=new Field(400,700);
 const a={x:130,y:100,r:20,vx:30,vy:0},b={x:162,y:100,r:20,vx:-20,vy:0};
 field.collide(a,b);
 assert.equal(a.vx,-20);assert.equal(b.vx,30);assert.equal(b.x-a.x,40);assert.equal(field.rings.length,1);
});
test('floating plates stay inside the viewport and flashes expire',()=>{
 const field=new Field(390,664);
 field.rings.push({x:10,y:20,age:.55});field.advance(.04);assert.equal(field.rings.length,0);
 for(let i=0;i<1500;i++){
  field.advance(.032);
  for(const p of field.items)assert(p.x>=p.r&&p.x<=field.w-p.r&&p.y>=p.r&&p.y<=field.h-p.r);
 }
});
