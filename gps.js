'use strict';
// Anchor against accumulated displacement, not every GPS wobble.
class RouteFilter {
  constructor(maxAccuracy=25,detectShort=false){this.maxAccuracy=maxAccuracy;this.detectShort=detectShort;this.reset()}
  reset(){this.anchor=null;this.lastFix=null;this.progress=[]}
  static distance(a,b){
    const r=Math.PI/180;
    const h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
    const n=Math.min(1,Math.max(0,h));
    return 12742000*Math.atan2(Math.sqrt(n),Math.sqrt(1-n));
  }
  shortEvidence(p,net){
    if(!this.detectShort)return false;
    if(Math.max(p.accuracy,this.anchor.accuracy)>30){this.progress=[];return false}
    const last=this.progress.at(-1)||this.anchor;
    const lastNet=RouteFilter.distance(this.anchor,last);
    const leg=RouteFilter.distance(last,p);
    if(net<lastNet-3){this.progress=[];return false}
    if(net-lastNet<Math.max(2,Math.min(4,p.accuracy*.16))||p.time-last.time<900)return false;
    this.progress.push(p);
    if(this.progress.length<3||p.time-this.anchor.time<4500)return false;
    let length=0,from=this.anchor,quality=this.anchor.accuracy;
    for(const point of this.progress){
      length+=RouteFilter.distance(from,point);
      quality=Math.max(quality,point.accuracy);
      from=point;
    }
    return net>=Math.max(7,quality*.55)&&net>=length*.88;
  }
  sample(p,now=Date.now()){
    if(![p.lat,p.lon,p.accuracy,p.time].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lon)>180||p.accuracy<=0||p.accuracy>this.maxAccuracy||now-p.time>15000||p.time-now>5000)
      return {state:'weak'};
    if(this.lastFix&&p.time<=this.lastFix.time)return {state:'duplicate'};
    if(this.lastFix&&p.time-this.lastFix.time>30000)this.reset();
    if(!this.anchor){
      this.anchor=this.lastFix=p;
      return {state:'anchor',point:{...p,break:true}};
    }
    const dt=(p.time-this.lastFix.time)/1000;
    const delta=RouteFilter.distance(this.lastFix,p);
    if(delta>7*dt+Math.max(4,(p.accuracy+this.lastFix.accuracy)*.6)){this.progress=[];return {state:'jump'}}
    this.lastFix=p;
    const meters=RouteFilter.distance(this.anchor,p);
    const noisy=Math.max(p.accuracy,this.anchor.accuracy);
    if(noisy>25&&p.accuracy*2<this.anchor.accuracy&&meters<=this.anchor.accuracy){
      this.anchor=p;this.progress=[];
      return {state:'anchor',point:{...p,break:true}};
    }
    const minimum=Math.max(4,(p.accuracy+this.anchor.accuracy)*.65,noisy>25?noisy:0);
    const short=meters<minimum;
    if(short&&!this.shortEvidence(p,meters))return {state:'waiting'};
    const coarse=noisy>25||short;
    this.anchor=p;this.progress=[];
    return {state:'moving',meters,point:p,coarse};
  }
}
