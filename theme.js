'use strict';
const themeButton=document.getElementById('theme');
let theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
try{theme=localStorage.getItem('running-theme')||theme}catch{}
function showTheme(){
  document.documentElement.dataset.theme=theme;
  themeButton.textContent=theme==='dark'?'Modo claro':'Modo oscuro';
  themeButton.setAttribute('aria-pressed',String(theme==='dark'));
}
themeButton.onclick=()=>{
  theme=theme==='dark'?'light':'dark';
  try{localStorage.setItem('running-theme',theme)}catch{}
  showTheme();
};
showTheme();

// Pointer state makes the reflection reliable during a touch hold.
let heldButton=null,heldPointer=null;
function releaseGlass(event){
  if(event&&'pointerId' in event&&event.pointerId!==heldPointer)return;
  heldButton?.classList.remove('glass-pressed');heldButton=null;heldPointer=null;
}
document.addEventListener('pointerdown',event=>{
  const button=event.target.closest('button:not(:disabled)');
  if(!button||!event.isPrimary||event.button!==0)return;
  releaseGlass();
  heldButton=button;heldPointer=event.pointerId;button.classList.add('glass-pressed');
});
for(const name of ['pointerup','pointercancel'])window.addEventListener(name,releaseGlass);
window.addEventListener('blur',releaseGlass);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseGlass()});
