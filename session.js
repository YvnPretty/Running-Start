'use strict';
class WalkSession {
  constructor(clock=()=>performance.now()){
    this.clock=clock;
    this.filter=new RouteFilter(65);
    this.data={meters:0,coarse:false,seconds:0,points:[],startedAt:new Date().toISOString()};
    this.since=null;
    this.finished=false;
  }
  resume(){
    if(this.since!==null||this.finished)return;
    this.filter.reset();
    this.since=this.clock();
  }
  get active(){return this.since!==null}
  elapsed(){return this.data.seconds+(this.active?Math.max(0,this.clock()-this.since)/1000:0)}
  pause(){this.data.seconds=this.elapsed();this.since=null}
  finish(){this.pause();this.finished=true;this.data.endedAt=new Date().toISOString()}
  accept(position,now=Date.now()){
    if(!this.active)return {state:'paused'};
    const {latitude:lat,longitude:lon,accuracy}=position.coords;
    const result=this.filter.sample({lat,lon,accuracy,time:position.timestamp},now);
    if(result.point){
      this.data.points.push(result.point);
      this.data.meters+=result.meters||0;
      if(result.coarse)this.data.coarse=true;
    }
    return result;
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
