'use strict';
function routeMap(){
  const node=document.getElementById('map'), trace=document.getElementById('trace');
  const empty=document.getElementById('mapEmpty'), note=document.getElementById('mapNote');
  const streets=document.getElementById('streets');
  let map,tiles,line,rough,start,end,fix,area,shown=false,points=[],follow=true;
  function setup(){
    if(map||!window.L)return;
    map=L.map(node,{scrollWheelZoom:false}).setView([23.6,-102.5],5);
    rough=L.polyline([],{className:'route-estimate',color:'#a578ff',weight:5,dashArray:'7 8',opacity:.9}).addTo(map);
    line=L.polyline([],{className:'route-measured',color:'#783bea',weight:6,opacity:.94}).addTo(map);
    tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxNativeZoom:19,maxZoom:20,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    map.on('dragstart',()=>{follow=false});
    tiles.on('tileerror',()=>message('No cargaron algunas calles. El trazo del GPS sigue funcionando.'));
    tiles.on('tileload',()=>message(''));
  }
  function message(text){note.textContent=text;note.hidden=!text}
  function center(){
    if(!map)return;
    if(!points.length){if(fix)map.setView(fix.getLatLng(),16,{animate:false});return}
    if(points.length===1)map.setView(points[0],17,{animate:false});
    else map.fitBounds(L.latLngBounds(points),{maxZoom:18,padding:[35,35],animate:false});
  }
  function fallback(segments,approximate){
    node.hidden=true;trace.hidden=false;
    trace.replaceChildren();
    if(!points.length)return;
    const [lat,lon]=points[0],cos=Math.cos(lat*Math.PI/180);
    const coords=points.map(p=>[(p[1]-lon)*cos,lat-p[0]]);
    let loX=0,hiX=0,loY=0,hiY=0;
    coords.forEach(([x,y])=>{loX=Math.min(loX,x);hiX=Math.max(hiX,x);loY=Math.min(loY,y);hiY=Math.max(hiY,y)});
    const scale=Math.min(520/Math.max(hiX-loX,.00008),220/Math.max(hiY-loY,.00008));
    let i=0;
    const xy=()=>{const [x,y]=coords[i++];return [300+(x-(hiX+loX)/2)*scale,150+(y-(hiY+loY)/2)*scale]};
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    const d=segments.map(s=>s.map((_,j)=>(j?'L':'M')+xy().join(' ')).join(' ')).join(' ');
    Object.entries({d,fill:'none',stroke:'currentColor','stroke-width':5,'stroke-linecap':'round','stroke-dasharray':approximate?'6 7':'none'}).forEach(([k,v])=>path.setAttribute(k,v));
    trace.append(path);
    for(const k of new Set([0,coords.length-1])){
      i=k;const [cx,cy]=xy(),dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
      Object.entries({cx,cy,r:6,fill:'currentColor'}).forEach(([n,v])=>dot.setAttribute(n,v));
      trace.append(dot);
    }
  }
  function paint(records,display=[]){
    const segments=WalkSession.segments(records);
    const visual=WalkSession.segments(display);
    const view=visual.length?visual:segments;
    points=(visual.length?visual:segments).flat();
    const dashed=visual.some(s=>s.length>1);
    document.getElementById('legend').hidden=!dashed;
    document.getElementById('center').disabled=(!points.length&&!fix)||!window.L;
    empty.hidden=!!points.length||!!fix;setup();
    if(!map){streets.disabled=true;message('Mapa de calles no disponible.');fallback(view,dashed);return}
    const show=streets.checked&&(points.length>0||!!fix);
    if(!show&&map.hasLayer(tiles))map.removeLayer(tiles);
    rough.setLatLngs(visual);line.setLatLngs(segments);
    if(start)start.remove();if(end)end.remove();
    if(points.length){
      start=L.circleMarker(points[0],{radius:6,color:'#fff',weight:2,fillColor:'#069675',fillOpacity:1}).addTo(map).bindTooltip('Inicio');
      if(points.length>1)end=L.circleMarker(points.at(-1),{radius:7,color:'#fff',weight:2,className:'route-end',fillColor:'#783bea',fillOpacity:1}).addTo(map).bindTooltip('Último punto');
      if(follow)center();
    }
    if(show&&!map.hasLayer(tiles))tiles.addTo(map);
    if(!show)message('');
  }
  document.getElementById('center').onclick=()=>{follow=true;center()};
  function position(p){
    if(!map||![p.latitude,p.longitude,p.accuracy].every(Number.isFinite)||
      Math.abs(p.latitude)>90||Math.abs(p.longitude)>180||p.accuracy<=0)return;
    const xy=[p.latitude,p.longitude];
    if(!fix){
      area=L.circle(xy,{className:'route-area',radius:Math.min(p.accuracy,1500),color:'#4b6dcc',fillOpacity:.1,weight:1}).addTo(map);
      fix=L.circleMarker(xy,{radius:6,color:'#fff',weight:2,className:'route-fix',fillColor:'#4b6dcc',fillOpacity:1}).addTo(map);
    }else{
      fix.setLatLng(xy);area.setLatLng(xy).setRadius(Math.min(p.accuracy,1500));
    }
    empty.hidden=true;
    document.getElementById('center').disabled=false;
    if(!shown&&follow){map.setView(xy,16,{animate:false});shown=true}
    if(streets.checked&&!map.hasLayer(tiles))tiles.addTo(map);
  }
  function clearFix(){if(fix)fix.remove();if(area)area.remove();fix=null;area=null;shown=false}
  function resize(){
    if(!map)return;
    map.invalidateSize({animate:false,pan:false});
    if(follow)center();
  }
  return {paint,position,clearFix,resize,recenter:()=>{follow=true;center()}};
}
