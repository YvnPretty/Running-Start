'use strict';
class WalkSession {
  constructor(clock=()=>performance.now()){
    this.clock=clock;
    this.filter=new RouteFilter(65,true);
    this.data={meters:0,coarse:false,seconds:0,points:[],trace:[],fixes:0,startedAt:new Date().toISOString()};
    this.since=null;
    this.traceAnchor=null;
    this.lastFixTime=-Infinity;
    this.finished=false;
  }
  resume(){
    if(this.since!==null||this.finished)return;
    this.filter.reset();
    this.traceAnchor=null;
    this.since=this.clock();
  }
  get active(){return this.since!==null}
  elapsed(){return this.data.seconds+(this.active?Math.max(0,this.clock()-this.since)/1000:0)}
  pause(){this.data.seconds=this.elapsed();this.since=null}
  finish(){this.pause();this.finished=true;this.data.endedAt=new Date().toISOString()}
  accept(position,now=Date.now()){
    if(!this.active)return {state:'paused'};
    const {latitude:lat,longitude:lon,accuracy}=position.coords;
    const p={lat,lon,accuracy,time:position.timestamp};
    if(![lat,lon,accuracy,p.time].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||
      accuracy<=0||now-p.time>15000||p.time-now>5000)return {state:'stale'};
    if(p.time<=this.lastFixTime)return {state:'duplicate'};
    this.lastFixTime=p.time;
    this.data.fixes++;
    const result=this.filter.sample(p,now);
    result.traceAdded=this.addTrace(p);
    if(result.point){
      this.data.points.push(result.point);
      this.data.meters+=result.meters||0;
      if(result.coarse)this.data.coarse=true;
    }
    return result;
  }
  addTrace(p){
    if(p.accuracy>100)return false;
    const from=this.traceAnchor;
    const gap=from?(p.time-from.time)/1000:Infinity;
    if(from&&gap<=30){
      const delta=RouteFilter.distance(from,p);
      const uncertainty=Math.max(from.accuracy,p.accuracy);
      if(delta<Math.max(2.5,Math.min(10,uncertainty*.2)))return false;
      if(delta>7*gap+Math.max(6,uncertainty*.7))return false;
    }
    this.data.trace.push({...p,break:!from||gap>30});
    this.traceAnchor=p;
    return true;
  }
  snapshot(){return {...this.data,seconds:this.elapsed()}}
  static steps(meters,cm){return Number.isFinite(meters)&&meters>0&&cm>=30&&cm<=150?Math.round(meters*100/cm):null}
  static time(seconds){return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,Math.floor(seconds)%60].map(n=>String(n).padStart(2,'0')).join(':')}
  static segments(points){
    return points.reduce((list,p)=>{
      if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon))return list;
      if(!list.length||p.break)list.push([]);
      list.at(-1).push([p.lat,p.lon]);
      return list;
    },[]);
  }
}
