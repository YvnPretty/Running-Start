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
