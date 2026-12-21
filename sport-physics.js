'use strict';
class SportField {
  constructor(width,height){
    this.w=width;this.h=height;this.rings=[];
    const r=Math.min(40,Math.max(22,width*.065));
    const seeds=[[.13,.14,48,7,1.08],[.85,.18,-41,-7,.93],[.19,.85,32,-10,.9],
      [.84,.81,-38,5,1.15],[.08,.47,27,18,.66],[.92,.53,-25,-16,.72]];
    this.items=seeds.slice(0,width<620?4:6).map(([x,y,vx,vy,scale],i)=>({
      x:x*width,y:y*height,vx,vy,r:r*scale,kind:i,angle:(i%2?1:-1)*.27,spin:(i%2?.20:-.17)
    }));
  }
  advance(dt){
    for(const p of this.items){
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;
      this.bound(p);
    }
    this.rings=this.rings.filter(p=>(p.age+=dt)<.56);
    for(let i=0;i<this.items.length;i++){
      for(let j=i+1;j<this.items.length;j++)this.collide(this.items[i],this.items[j]);
    }
    for(const p of this.items)this.bound(p);
  }
  bound(p){
    const inset=p.r+3;
    if(p.x<inset){p.x=inset;p.vx=Math.abs(p.vx)}
    if(p.x>this.w-inset){p.x=this.w-inset;p.vx=-Math.abs(p.vx)}
    if(p.y<inset){p.y=inset;p.vy=Math.abs(p.vy)}
    if(p.y>this.h-inset){p.y=this.h-inset;p.vy=-Math.abs(p.vy)}
  }
  collide(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),overlap=a.r+b.r-d;
    if(overlap<=0)return;
    const x=d?dx/d:1,y=d?dy/d:0,pad=overlap/2;
    a.x-=x*pad;a.y-=y*pad;b.x+=x*pad;b.y+=y*pad;
    const speed=(a.vx-b.vx)*x+(a.vy-b.vy)*y;
    if(speed<=0)return;
    a.vx-=x*speed;a.vy-=y*speed;b.vx+=x*speed;b.vy+=y*speed;
    this.rings.push({x:a.x+x*a.r,y:a.y+y*a.r,age:0});
  }
}
