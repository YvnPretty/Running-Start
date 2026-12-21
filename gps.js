'use strict';
// Anchor against accumulated displacement, not every GPS wobble.
class RouteFilter {
  constructor(){this.reset()}
  reset(){this.anchor=null;this.lastFix=null}
  static distance(a,b){
    const r=Math.PI/180;
    const h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
    const n=Math.min(1,Math.max(0,h));
    return 12742000*Math.atan2(Math.sqrt(n),Math.sqrt(1-n));
  }
  sample(p,now=Date.now()){
    if(![p.lat,p.lon,p.accuracy,p.time].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lon)>180||p.accuracy<=0||p.accuracy>25||now-p.time>15000||p.time-now>5000)
      return {state:'weak'};
    if(this.lastFix&&p.time<=this.lastFix.time)return {state:'duplicate'};
    if(this.lastFix&&p.time-this.lastFix.time>30000)this.reset();
    if(!this.anchor){
      this.anchor=this.lastFix=p;
      return {state:'anchor',point:{...p,break:true}};
    }
    const dt=(p.time-this.lastFix.time)/1000;
    const delta=RouteFilter.distance(this.lastFix,p);
    if(delta>7*dt+Math.max(4,(p.accuracy+this.lastFix.accuracy)*.6))return {state:'jump'};
    this.lastFix=p;
    const meters=RouteFilter.distance(this.anchor,p);
    if(meters<Math.max(4,(p.accuracy+this.anchor.accuracy)*.65))return {state:'waiting'};
    this.anchor=p;
    return {state:'moving',meters,point:p};
  }
}
