'use strict';
// Uses physical readings only. It is an estimate, not Android's native step counter.
class StepDetector {
  constructor(){this.reset();}
  reset(){this.baseline=null;this.previousTime=null;this.lastStep=-Infinity;this.armed=true;this.source=null;}
  sample(vector,source,now,threshold){
    if(!vector||![vector.x,vector.y,vector.z].every(Number.isFinite))return null;
    const magnitude=Math.hypot(vector.x,vector.y,vector.z);
    if(this.source!==source||this.previousTime===null||now-this.previousTime>1500){this.reset();this.source=source;this.baseline=magnitude;this.previousTime=now;return {step:false,signal:0};}
    const dt=Math.max(1,now-this.previousTime);this.previousTime=now;
    let signal;
    if(source==='linear')signal=magnitude;
    else {const alpha=1-Math.exp(-dt/900);this.baseline+=alpha*(magnitude-this.baseline);signal=magnitude-this.baseline;}
    if(signal<threshold*.35)this.armed=true;
    const step=this.armed&&signal>=threshold&&now-this.lastStep>=300;
    if(step){this.armed=false;this.lastStep=now;}
    return {step,signal};
  }
}
