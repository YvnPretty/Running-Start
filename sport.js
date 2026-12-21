'use strict';
(()=>{
  const entry=document.getElementById('entry'),lobby=document.getElementById('raceLobby');
  const backdrop=document.getElementById('sportBackdrop'),canvas=document.createElement('canvas');
  canvas.className='sport-canvas';canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let field,frame=0,last=0,host,accent,ink;
  function path(n,r,round){
    ctx.beginPath();
    for(let i=0;i<n;i++){
      const a=(i*2*Math.PI/n)+round;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.closePath();
  }
  function object(p){
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
    const r=p.r,g=ctx.createLinearGradient(-r,-r,r,r),circle=p.kind%3===1;
    g.addColorStop(0,'rgba(255,255,255,.2)');g.addColorStop(.43,'rgba(255,255,255,.035)');g.addColorStop(1,accent);
    ctx.globalAlpha=.43;
    if(circle){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2)}
    else path(p.kind%3===0?6:4,r,p.kind%3===0?0:Math.PI/4);
    ctx.fillStyle=g;ctx.fill();
    ctx.globalAlpha=.44;ctx.lineWidth=1;ctx.strokeStyle=ink;ctx.stroke();
    ctx.globalAlpha=.88;ctx.strokeStyle=accent;ctx.lineWidth=Math.max(2,r*.08);ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();
    if(circle){ctx.arc(0,0,r*.59,-Math.PI*.75,Math.PI*.32);ctx.moveTo(0,0);ctx.lineTo(r*.28,-r*.36)}
    else for(const x of [-.16,.21]){
      ctx.moveTo((x-.18)*r,-r*.28);ctx.lineTo((x+.10)*r,0);ctx.lineTo((x-.18)*r,r*.28);
    }
    ctx.stroke();ctx.restore();
  }
  function paint(){
    ctx.clearRect(0,0,field.w,field.h);
    for(const p of field.items)object(p);
    for(const p of field.rings){
      ctx.save();ctx.globalAlpha=.31*(1-p.age/.56);ctx.strokeStyle=accent;ctx.lineWidth=1.25;
      ctx.beginPath();ctx.arc(p.x,p.y,5+42*p.age,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
  }
  function run(t){
    if(!last||t-last>=27){field.advance(last?Math.min(.05,(t-last)/1000):0);last=t;paint()}
    frame=requestAnimationFrame(run);
  }
  function sync(){
    cancelAnimationFrame(frame);frame=0;last=0;
    const welcome=!entry.hidden,waiting=!lobby.hidden;
    const target=welcome?entry:waiting?backdrop:null;
    backdrop.hidden=!waiting||welcome;
    document.body.classList.toggle('sport-lobby',waiting&&!welcome);
    if(!target||document.hidden){canvas.hidden=true;return}
    if(host!==target){host=target;host.prepend(canvas)}
    canvas.hidden=false;
    const width=target.clientWidth,height=target.clientHeight,dpr=Math.min(devicePixelRatio||1,1.5);
    if(!width||!height)return;
    if(!field||field.w!==width||field.h!==height){
      field=new SportField(width,height);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    const theme=getComputedStyle(document.documentElement);
    accent=theme.getPropertyValue('--sport-accent').trim();
    ink=theme.getPropertyValue('--sport-edge').trim();
    paint();
    if(!reduced.matches)frame=requestAnimationFrame(run);
  }
  const observer=new MutationObserver(sync);
  observer.observe(entry,{attributes:true,attributeFilter:['hidden']});
  observer.observe(lobby,{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  reduced.addEventListener('change',sync);
  window.addEventListener('resize',sync,{passive:true});
  document.addEventListener('visibilitychange',sync);
  sync();
})();
