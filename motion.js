'use strict';
// Uses physical readings only. It is an estimate, not Android's native step counter.
class StepDetector {
  constructor(){this.reset();}
  reset(){this.baseline=null;this.previousTime=null;this.lastStep=-Infinity;this.armed=true;this.source=null;this.streak=0;}
  sample(vector,source,now,threshold){
    if(!vector||![vector.x,vector.y,vector.z].every(Number.isFinite))return null;
    const magnitude=Math.hypot(vector.x,vector.y,vector.z);
    if(this.source!==source||this.previousTime===null||now-this.previousTime>1500){this.reset();this.source=source;this.baseline=magnitude;this.previousTime=now;return {step:false,steps:0,signal:0};}
    const dt=Math.max(1,now-this.previousTime);this.previousTime=now;
    let signal;
    if(source==='linear')signal=magnitude;
    else {const alpha=1-Math.exp(-dt/900);this.baseline+=alpha*(magnitude-this.baseline);signal=magnitude-this.baseline;}
    if(signal<threshold*.35)this.armed=true;
    const step=this.armed&&signal>=threshold&&now-this.lastStep>=300;
    let steps=0;
    if(step){
      const gap=now-this.lastStep;
      this.streak=gap>1250?1:this.streak+1;
      this.armed=false;this.lastStep=now;
      // Wait for a walking rhythm before crediting the first three impacts.
      steps=this.streak===3?3:this.streak>3?1:0;
    }
    return {step:steps>0,steps,signal};
  }
}
