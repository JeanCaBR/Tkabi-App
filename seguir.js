/* Tkabi App · modo exploración: el mapa sigue la ubicación y puede girar. El botón de brújula cambia entre
   norte fijo, brújula (gira hacia donde apunta el teléfono) y giro libre (dos dedos, o arrastrar el botón).
   Lo usan el Mapa (mapa/) y el visor de mapas compartidos (ver/). Código propio, sin librerías.
   Al girar, el contenedor de Leaflet pasa a ser un cuadrado más grande que la pantalla y se gira entero;
   los símbolos, globos y textos se giran al revés para que se lean derechos. */
(function(){
'use strict';
const el=map.getContainer(),raiz=document.documentElement,$i=id=>document.getElementById(id);
let SEG=false,VER=false,BRU=false,LIB=false,GIRO=false,ang=0,meta=0,raf=0,W=null,wl=null,ult=null,ultT=0,ajena=0,primero=false,conSensor=false,tSensor=0,propio=false,cono=null,ref=null,LADO=0,cara=null,conoA=null,rafC=0,ultC=null;

/* ---------- estructura ---------- */
const st=document.createElement('style');
st.textContent=`#mgiro{position:absolute;top:44px;left:0;right:0;bottom:calc(var(--dock,60px) + env(safe-area-inset-bottom));overflow:hidden;z-index:0;background:#dde3da}
#mgiro>#map{top:0;left:0;right:0;bottom:0}
#mgiro>#map.giro{right:auto;bottom:auto;will-change:transform}
.fabs button.on{background:var(--pri);color:var(--card)}
#bbr{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}#bbr.lib{box-shadow:0 0 0 3px var(--pri),0 2px 8px #0005}#bbr.gira{cursor:grabbing}
#bbr svg{transition:none;pointer-events:none}#bbr .n{fill:#e03131;stroke:#e03131}#bbr .s{fill:currentColor;fill-opacity:.35}
.yop{display:block;box-sizing:border-box;width:18px;height:18px;border-radius:50%;background:#1d6fd8;border:3px solid #fff;box-shadow:0 0 0 1px #0005,0 1px 4px #0007}
/* sin reservar memoria gráfica de más para las capas de dibujo */
svg.leaflet-zoom-animated{will-change:auto!important}
.mk,.gn{transform:translate(-50%,-50%) scale(var(--tm,1))}#map.chico .sl{display:none}.mk.mv{transform:translate(-50%,-50%)}#map.chico .mk.mv .sl{display:block}
#tkt{position:absolute;left:10px;right:10px;bottom:calc(var(--dock,60px) + env(safe-area-inset-bottom) + 12px);z-index:960;max-width:420px;margin:0 auto;padding:12px 14px;border-radius:16px;background:var(--card);color:var(--ink);box-shadow:0 3px 16px #0007;font:15px system-ui,sans-serif}#tkt[hidden]{display:none}
#tkt b{font-size:16px}#tkt .f{display:flex;align-items:center;gap:10px;min-height:44px}#tkt input[type=range]{flex:1;min-width:0;height:36px;accent-color:var(--pri)}#tkt label{display:flex;flex:1;align-items:center;gap:9px;min-height:44px}#tkt input[type=checkbox]{width:22px;height:22px;accent-color:var(--pri)}#tkt i{flex:none;border-radius:50%;background:var(--pri)}#tkt button{min-height:42px;padding:0 18px;border:0;border-radius:10px;background:var(--pri);color:var(--onpri,#fff);font:700 15px system-ui,sans-serif}
.tkcono{position:absolute;left:-17px;top:-37px;width:34px;height:34px;pointer-events:none;transform-origin:17px 37px}
@media (max-height:720px){#ftools{gap:5px}#ftools button{height:37px}}
@media (max-height:480px){.fabs{top:52px}.tkcr{right:62px}}
@media print{#mgiro{position:static;overflow:visible}}`;
document.head.appendChild(st);
const caja=document.createElement('div');caja.id='mgiro';
if(el.classList.contains('leaflet-touch'))caja.classList.add('leaflet-touch');
el.parentNode.insertBefore(caja,el);caja.appendChild(el);
/* los botones de acercar y los créditos no giran */
caja.appendChild(map._controlContainer);
{const cr=el.querySelector('.tkcr');if(cr)caja.appendChild(cr)}
const bg=$i('bg')||$i('bloc'),bbr=document.createElement('button');
bbr.type='button';bbr.id='bbr';bbr.title='Brújula';bbr.setAttribute('aria-label','Brújula: girar el mapa hacia donde apunta el teléfono');bbr.setAttribute('aria-pressed','false');
bbr.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="n" d="M12 2.5 15.6 12H8.4z"/><path class="s" d="M12 21.5 8.4 12h7.2z"/></svg>';
bg.after(bbr);bg.title='Seguir mi ubicación';bg.setAttribute('aria-label','Seguir mi ubicación');bg.setAttribute('aria-pressed','false');
map.invalidateSize({animate:false});

/* ---------- Leaflet con el mapa girado ---------- */
const local=(dx,dy)=>{const a=ang*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return[dx*c+dy*s,-dx*s+dy*c]};
const M0=L.Map.prototype.mouseEventToContainerPoint;
map.mouseEventToContainerPoint=function(e){
  if(!GIRO)return M0.call(this,e);
  const r=caja.getBoundingClientRect(),p=local(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  return L.point(LADO/2+p[0],LADO/2+p[1]);
};
const D0=L.Draggable.prototype._onMove;
L.Draggable.prototype._onMove=function(e){
  if(!GIRO||!this._enabled||(e.touches&&e.touches.length>1))return D0.call(this,e);
  const f=e.touches&&e.touches.length===1?e.touches[0]:e,i=this._startPoint,p=local(f.clientX-i.x,f.clientY-i.y),q={clientX:i.x+p[0],clientY:i.y+p[1]};
  this._parentScale={x:1,y:1};
  return D0.call(this,{type:e.type,target:e.target,srcElement:e.target,touches:e.touches?[q]:undefined,clientX:q.clientX,clientY:q.clientY,preventDefault(){if(e.cancelable)e.preventDefault()},stopPropagation(){e.stopPropagation()}});
};
/* menos memoria gráfica: Leaflet pone cada imagen del mapa en una capa propia; así comparten la de su nivel */
const plano=t=>{const p=t&&t._leaflet_pos;if(p)t.style.transform='translate('+p.x+'px,'+p.y+'px)'};
const AT0=L.GridLayer.prototype._addTile;
L.GridLayer.prototype._addTile=function(c,f){const r=AT0.call(this,c,f),t=this._tiles[this._tileCoordsToKey(c)];if(t)plano(t.el);return r};
map.eachLayer(l=>{if(l._tiles)Object.values(l._tiles).forEach(t=>plano(t.el))});
const derecho=(x,o)=>{if(x&&GIRO){x.style.transformOrigin=o;x.style.transform+=' rotate(var(--rg))'}};
const S0=L.Marker.prototype._setPos;
L.Marker.prototype._setPos=function(p){
  S0.call(this,p);if(!this._icon)return;
  /* desplazamiento plano: así los símbolos no ocupan cada uno su propia capa gráfica */
  this._icon.style.transform='translate('+p.x+'px,'+p.y+'px)';
  if(!GIRO)return;
  const o=this.options.icon.options,z=o.iconSize&&L.point(o.iconSize),a=o.iconAnchor?L.point(o.iconAnchor):z?z.divideBy(2):L.point(0,0);
  derecho(this._icon,a.x+'px '+a.y+'px');
};
const globo=o=>{if(!GIRO||!o._container)return;const a=o._getAnchor();derecho(o._container,(-a.x-o._containerLeft)+'px calc(100% + '+(o._containerBottom-a.y)+'px)')};
['_updatePosition','_animateZoom'].forEach(k=>{const f=L.DivOverlay.prototype[k];L.DivOverlay.prototype[k]=function(){const r=f.apply(this,arguments);if(this._map)globo(this);return r}});
const T0=L.Tooltip.prototype._setPosition;
L.Tooltip.prototype._setPosition=function(p){T0.call(this,p);if(!GIRO)return;const q=L.DomUtil.getPosition(this._container);derecho(this._container,(p.x-q.x)+'px '+(p.y-q.y)+'px')};
const A0=L.Popup.prototype._adjustPan;
L.Popup.prototype._adjustPan=function(){if(!GIRO)return A0.apply(this,arguments)};

/* cono que muestra hacia dónde apunta el teléfono: se ve en todos los modos mientras el punto de ubicación esté al día */
const vivo=()=>!!ult&&(VER||(REC&&REC.estado==='rec')||Date.now()-ultT<60000);
function ponerCono(){
  if(cara==null||!vivo()){if(cono){cono.remove();cono=null;conoA=null}return}
  if(cono){if(cono._ll!==ult){cono._ll=ult;cono.setLatLng(ult)}}
  else{cono=L.marker(ult,{interactive:false,keyboard:false,pane:map.getPane('yo')?'yo':'markerPane',zIndexOffset:-500,icon:L.divIcon({className:'',iconSize:[0,0],html:'<svg class="tkcono" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 33 4 5Q17-3 30 5z" fill="#1d6fd8" fill-opacity=".55" stroke="#fff" stroke-opacity=".7" stroke-width="1"/></svg>'})}).addTo(map);cono._ll=ult}
  if(!rafC)rafC=requestAnimationFrame(girarCono);
}
function girarCono(){
  rafC=0;if(!cono||!cono._icon||cara==null)return;
  if(conoA==null)conoA=cara;
  const d=dif(cara,conoA);conoA=Math.abs(d)<.4?cara:((conoA+d*.25)%360+360)%360;
  cono._icon.firstElementChild.style.transform='rotate('+(conoA+(GIRO?ang:0)).toFixed(1)+'deg)';
  if(conoA!==cara)rafC=requestAnimationFrame(girarCono);
}
function rehacer(){map.eachLayer(l=>{if(l._icon&&l.update)l.update();else if(l instanceof L.DivOverlay&&l._map)l._updatePosition()})}
function medir(){
  if(!GIRO)return;
  const w=caja.clientWidth,h=caja.clientHeight;LADO=Math.ceil(Math.hypot(w,h));
  el.style.width=el.style.height=LADO+'px';el.style.left=(w-LADO)/2+'px';el.style.top=(h-LADO)/2+'px';
  vista();
}
/* zona donde caben las letras y números de la cuadrícula: con la brújula, un cuadrado que se ve en cualquier ángulo;
   en giro libre, el rectángulo más grande que cabe en la pantalla con el ángulo actual */
function vista(){
  const w=caja.clientWidth,h=caja.clientHeight,m=Math.min(w,h);let a=m,b=m;
  if(LIB){const k=ang*Math.PI/180,c=Math.abs(Math.cos(k)),s=Math.abs(Math.sin(k)),t=Math.min(w/(w*c+h*s),h/(w*s+h*c));if(t*t*w*h>m*m*.5){a=w*t;b=h*t}}
  map.vista={x:(LADO-a)/2,y:(LADO-b)/2,w:a,h:b};
}
const acomodar=()=>{if(LIB){vista();map.fire('moveend')}};
function pintarAng(){
  el.style.transform=GIRO?'rotate('+ang.toFixed(2)+'deg)':'';el.style.setProperty('--rg',(-ang).toFixed(2)+'deg');
  bbr.firstChild.style.transform='rotate('+(GIRO?ang:0).toFixed(1)+'deg)';
  if(cono&&!rafC)girarCono();
}
function girar(v){
  if(v===GIRO)return;
  map.stop();GIRO=v;
  if(v){el.classList.add('giro');medir()}
  else{ang=meta=0;map.vista=null;el.classList.remove('giro');['width','height','left','top','transform'].forEach(k=>el.style[k]='');[...el.querySelectorAll('.leaflet-marker-icon,.leaflet-popup,.leaflet-tooltip')].forEach(x=>x.style.transformOrigin='')}
  pintarAng();map.invalidateSize({animate:false,pan:true});rehacer();ponerCono();
}
/* la barra de grabación no debe tapar los botones */
{const rec=$i('rec'),fb=document.querySelector('.fabs');
if(rec&&fb&&window.ResizeObserver)new ResizeObserver(()=>{fb.style.top=rec.hidden||!rec.offsetHeight||rec.getBoundingClientRect().right<fb.getBoundingClientRect().left?'':Math.max(100,rec.offsetTop+rec.offsetHeight+10)+'px'}).observe(rec);addEventListener('resize',()=>{if(!rec.hidden&&rec.getBoundingClientRect().right<fb.getBoundingClientRect().left)fb.style.top=''})}
addEventListener('resize',()=>{if(GIRO){medir();map.invalidateSize({animate:false})}});

/* ---------- brújula ---------- */
const dif=(a,b)=>((a-b+540)%360+360)%360-180;
function paso(){
  raf=0;if(!GIRO)return;
  const mueve=L.Draggable._dragging||el.querySelector('.mv'),d=dif(meta,ang);
  if(!mueve){if(Math.abs(d)>.25){ang=((ang+d*.2)%360+360)%360;pintarAng()}else return}
  raf=requestAnimationFrame(paso);
}
/* rumbo: hacia dónde apunta la parte de arriba de la pantalla, en grados desde el norte */
function rumbo(r){if(!BRU)return;const nuevo=!GIRO;if(nuevo)girar(true);meta=(360-r)%360;if(nuevo){ang=meta;pintarAng()}if(!raf&&Math.abs(dif(meta,ang))>1.2)raf=requestAnimationFrame(paso)}
function orienta(e){
  let r=null;const giroP=(screen.orientation&&screen.orientation.angle)||window.orientation||0;
  if(typeof e.webkitCompassHeading==='number'&&e.webkitCompassHeading>=0)r=e.webkitCompassHeading+giroP;
  else if(e.alpha!=null&&e.beta!=null&&e.gamma!=null&&(e.absolute||e.type==='deviceorientationabsolute')){
    const k=Math.PI/180,a=e.alpha*k,b=e.beta*k,g=e.gamma*k,t=giroP*k,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
    /* suma de «arriba de la pantalla» y «hacia donde mira la cámara»: sirve con el teléfono acostado o levantado */
    const X=[ca*cg-sa*sb*sg,cg*sa+ca*sb*sg],Y=[-cb*sa,ca*cb],Z=[ca*sg+cg*sa*sb,sa*sg-ca*cg*sb];
    const x=X[0]*Math.sin(t)+Y[0]*Math.cos(t)-Z[0],y=X[1]*Math.sin(t)+Y[1]*Math.cos(t)-Z[1];
    if(Math.hypot(x,y)<.15)return;
    r=Math.atan2(x,y)/k;
  }
  if(r==null||!isFinite(r))return;
  conSensor=true;r=(r%360+360)%360;rumbo(r);
  if(cara==null||Math.abs(dif(r,cara))>1){cara=r;ponerCono()}
}
const EV='ondeviceorientationabsolute' in window?'deviceorientationabsolute':'deviceorientation';
/* la brújula del teléfono se escucha solo si hace falta: modo brújula o punto de ubicación al día, con la app a la vista */
function sensor(){window[document.visibilityState==='visible'&&(BRU||vivo())?'addEventListener':'removeEventListener'](EV,orienta)}
setInterval(()=>{if(ult&&!vivo()){sensor();ponerCono()}},15000);
/* iPhone (y algunos navegadores) piden permiso, y solo tras un toque; si no lo dan, se usa la dirección del avance */
let pedido=false;
function permiso(){
  const O=window.DeviceOrientationEvent;if(pedido||!O||typeof O.requestPermission!=='function')return;
  pedido=true;try{O.requestPermission().then(p=>{if(p==='granted'){window.removeEventListener(EV,orienta);sensor()}}).catch(()=>{pedido=false})}catch(e){pedido=false}
}
function brujula(v){
  if(v===BRU)return;
  if(v){
    LIB=false;
    permiso();
    BRU=true;conSensor=false;ref=null;sensor();
    if(!SEG)seguir(true,true);
    toast('El mapa gira hacia donde apunta el teléfono. Si no coincide, muévalo en forma de 8 para calibrarlo.',5000);
    clearTimeout(tSensor);tSensor=setTimeout(()=>{if(BRU&&!conSensor)toast('No se recibe la brújula de este dispositivo. El mapa girará según su avance.',5000)},4000);
  }else{callar();girar(false)}
  botones();
}
function callar(){BRU=false;clearTimeout(tSensor);sensor()}

/* ---------- giro libre ---------- */
const COMPU=matchMedia('(pointer:fine)').matches&&!navigator.maxTouchPoints;
function libre(v,callado){
  if(v===LIB)return;
  if(v){
    if(BRU)callar();
    LIB=true;girar(true);meta=ang;acomodar();
    if(!COMPU)mirar(true);
    if(!callado)toast(COMPU?'Giro libre: mantenga apretado el botón de la brújula y mueva el mouse hacia arriba o hacia abajo.':'Giro libre: gire el mapa con dos dedos, o deslice el dedo desde el botón de la brújula.',5000);
  }else{LIB=false;girar(false)}
  botones();
}
function poner(a){ang=meta=(a%360+360)%360;pintarAng()}
const alNorte=()=>{if(Math.abs(dif(0,ang))<4)poner(0)};
/* dos dedos: se atiende antes que Leaflet, para que el acercamiento use el ángulo nuevo */
let dedos=null;
const angD=t=>Math.atan2(t[1].clientY-t[0].clientY,t[1].clientX-t[0].clientX)*180/Math.PI;
const inicioD=e=>{dedos=LIB&&e.touches.length===2&&el.contains(e.touches[0].target)&&el.contains(e.touches[1].target)?{a:angD(e.touches),s:0,on:false}:null};
document.addEventListener('touchstart',inicioD,{capture:true,passive:true});
document.addEventListener('touchmove',e=>{
  if(!dedos||!LIB||e.touches.length!==2)return;
  const a=angD(e.touches),d=dif(a,dedos.a);dedos.a=a;
  if(!dedos.on){dedos.s+=d;if(Math.abs(dedos.s)<5)return;dedos.on=true;return} /* un acercamiento normal no gira el mapa */
  poner(ang+d);
},{capture:true,passive:true});
['touchend','touchcancel'].forEach(k=>document.addEventListener(k,()=>{if(dedos&&dedos.on){alNorte();setTimeout(acomodar,300)}dedos=null},{capture:true,passive:true}));
/* arrastrar desde el botón: arriba o a la derecha gira a la derecha; abajo o a la izquierda, a la izquierda */
let tira=null,sinClic=false;
bbr.addEventListener('pointerdown',e=>{if(e.button)return;sinClic=false;tira={x:e.clientX,y:e.clientY,a:ang,on:false};try{bbr.setPointerCapture(e.pointerId)}catch(x){}});
bbr.addEventListener('pointermove',e=>{
  if(!tira)return;const dx=e.clientX-tira.x,dy=e.clientY-tira.y;
  if(!tira.on){if(Math.hypot(dx,dy)<6)return;tira.on=true;bbr.classList.add('gira');libre(true,true);tira.a=ang;tira.x=e.clientX;tira.y=e.clientY;return}
  poner(tira.a+(dx-dy)*.7);
});
const sueltaB=()=>{if(tira&&tira.on){sinClic=true;setTimeout(()=>{sinClic=false},300);alNorte();acomodar()}tira=null;bbr.classList.remove('gira')};
bbr.addEventListener('pointerup',sueltaB);bbr.addEventListener('pointercancel',sueltaB);
bbr.addEventListener('contextmenu',e=>e.preventDefault());
bbr.addEventListener('keydown',e=>{const d={ArrowUp:10,ArrowRight:10,ArrowDown:-10,ArrowLeft:-10}[e.key];if(!d)return;e.preventDefault();libre(true,true);poner(ang+d);acomodar()});

/* ---------- seguir la ubicación ---------- */
function botones(){
  [[bg,SEG],[bbr,BRU]].forEach(([b,v])=>{b.classList.toggle('on',v);b.setAttribute('aria-pressed',String(v))});
  bbr.classList.toggle('lib',LIB);bbr.title=BRU?'Brújula: gira con el teléfono':LIB?'Giro libre':'Norte fijo';
  bbr.setAttribute('aria-label',(BRU?'Mapa girando con la brújula. Tocar para giro libre':LIB?'Giro libre del mapa. Tocar para volver al norte':'Norte fijo. Tocar para girar el mapa'));
  map.options.touchZoom=map.options.doubleClickZoom=map.options.scrollWheelZoom=SEG?'center':true;
}
function fijar(ll,z){propio=true;try{if(z)map.setView(ll,z);else map.panTo(ll,{duration:.6,easeLinearity:.6,noMoveStart:true})}finally{propio=false}}
function centrar(){
  if(!SEG||!ult||map._animatingZoom||L.Draggable._dragging||el.querySelector('.mv'))return;
  if(primero){primero=false;bg.classList.remove('busy');fijar(ult,Math.max(map.getZoom(),17));return}
  if(map.latLngToContainerPoint(ult).distanceTo(map.getSize().divideBy(2))>2)fijar(ult);
}
const yo0=mostrarYo;
mostrarYo=function(c){
  yo0(c);if(!propioGPS)ajena=Date.now();
  ult=[c.latitude,c.longitude];ultT=Date.now();ultC=c;
  if(!conSensor){
    if(!ref)ref=ult;
    else if(map.distance(ref,ult)>Math.max(8,(c.accuracy||0)*.6)){
      const k=Math.PI/180,p1=ref[0]*k,p2=ult[0]*k,dl=(ult[1]-ref[1])*k;ref=ult;
      cara=(Math.atan2(Math.sin(dl)*Math.cos(p2),Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl))/k+360)%360;rumbo(cara);
    }
  }
  sensor();ponerCono();
  centrar();
};
let propioGPS=false;
function vigila(v){
  if(W!=null){navigator.geolocation.clearWatch(W);W=null}
  if(!v||document.visibilityState!=='visible'||TKW)return; /* mientras se espera señal para un track, esa espera usa el GPS */
  W=navigator.geolocation.watchPosition(p=>{
    if(!VER||Date.now()-ajena<6000)return; /* al grabar un track, la posición ya viene de la grabación */
    propioGPS=true;try{mostrarYo(p.coords)}finally{propioGPS=false}
  },e=>{
    if(!VER)return;
    if(e.code===1){VER=false;vigila(false);seguir(false);if(BRU)brujula(false);toast('Active el GPS y permita el acceso a la ubicación.',4000)}
    else if(primero||!ult)toast('Buscando señal GPS… salga a cielo abierto.',4000);
  },{enableHighAccuracy:true,timeout:30000,maximumAge:2000});
}
/* «Ver» y «seguir» son cosas distintas: el punto azul sigue al día al usar la brújula, el giro libre o al arrastrar el mapa,
   aunque el mapa ya no se centre en la persona. El GPS se apaga al salir del mapa o dejar la pantalla. */
function mirar(v){
  if(v===VER||(v&&!navigator.geolocation))return;
  VER=v;vigila(v);
  /* mientras el GPS se afina, se muestra enseguida la última posición que el teléfono ya conocía */
  if(v&&(!ult||Date.now()-ultT>15000))navigator.geolocation.getCurrentPosition(p=>{
    if(!VER||(ult&&Date.now()-ultT<15000))return;propioGPS=true;try{mostrarYo(p.coords)}finally{propioGPS=false}
  },()=>{},{enableHighAccuracy:false,timeout:8000,maximumAge:120000});
}
async function pantalla(v){
  try{if(wl){wl.release().catch(()=>{});wl=null}if(v&&navigator.wakeLock&&document.visibilityState==='visible'){const x=await navigator.wakeLock.request('screen');if(SEG)wl=x;else x.release()}}catch(e){}
}
function seguir(v,callado){
  if(v&&!navigator.geolocation){toast('Este navegador no tiene GPS',3000);return}
  if(v===SEG)return;
  if(v)permiso();
  SEG=v;botones();if(v)mirar(true);pantalla(v);
  if(v){
    primero=true;bg.classList.add('busy');
    if(ult&&Date.now()-ultT<15000)centrar();
    if(!callado)toast('El mapa sigue su ubicación. Mueva el mapa con el dedo para dejar de seguirla.',4000);
  }else{primero=false;bg.classList.remove('busy')}
}
bg.onclick=()=>{if(SEG){seguir(false);toast('El mapa ya no sigue su ubicación.',2000)}else seguir(true)};
/* norte fijo → brújula → giro libre → norte fijo; en computadora se omite la brújula */
bbr.onclick=()=>{
  if(sinClic){sinClic=false;return}
  if(LIB){libre(false);toast('Norte fijo.',2000)}
  else if(BRU||COMPU)libre(true);
  else brujula(true);
};
botones();
map.on('dragstart',()=>{if(SEG){seguir(false);toast('Toque el botón de ubicación para volver a seguirla.',2500)}});
/* si otra función lleva el mapa a otro lugar (ver todo, ir a un punto…), se deja de seguir */
const V0=map.setView;
map.setView=function(c,z,o){
  if(SEG&&!propio&&c){const q=L.latLng(c);if(map.distance(q,map.getCenter())>5&&(!ult||map.distance(q,ult)>60))seguir(false)}
  return V0.call(this,c,z,o);
};
const F0=map.fitBounds;map.fitBounds=function(){if(SEG)seguir(false);return F0.apply(this,arguments)};
/* al grabar un track el mapa avanza con la persona */
const EG0=esperarGPS;esperarGPS=function(){if(VER&&!TKW&&!REC)vigila(false);const r=EG0.apply(this,arguments);if(!TKW&&VER)vigila(true);return r};
const CE0=cancelarEspera;cancelarEspera=function(){const r=CE0.apply(this,arguments);if(VER){if(ultC)yo0(ultC);vigila(true)}return r};
const R0=arrancarRec;arrancarRec=function(){const r=R0.apply(this,arguments);if(VER)vigila(true);if(REC&&REC.estado==='rec')seguir(true,true);return r};
const RE0=reanudarTrack;reanudarTrack=function(){const r=RE0.apply(this,arguments);if(REC&&REC.estado==='rec')seguir(true,true);return r};
if(REC&&REC.estado==='rec')seguir(true,true);
document.addEventListener('visibilitychange',()=>{
  const v=document.visibilityState==='visible';
  if(VER)vigila(v);if(SEG)pantalla(v);
  sensor();
});
/* ---------- tamaño de íconos y líneas: lo elige la persona y, si quiere, se achican al alejar el mapa ---------- */
let TAM={k:1,a:1},FL=1;
try{TAM=Object.assign(TAM,JSON.parse(localStorage.getItem('tkabi-tam')||'{}'))}catch(e){}
const US=L.SVG.prototype._updateStyle;
L.SVG.prototype._updateStyle=function(l){US.call(this,l);const o=l.options;if(l._path&&o.stroke&&o.opacity&&o.weight>=2.500&&FL!==1)l._path.setAttribute('stroke-width',(o.weight*FL).toFixed(2))};
function tamano(){
  const z=map.getZoom(),a=TAM.a?Math.min(1,Math.max(.3,1-(17-z)*.115)):1,t=Math.max(.25,TAM.k*a),f=Math.max(.35,Math.min(1.500,Math.sqrt(TAM.k)*(TAM.a?Math.min(1,Math.max(.45,1-(16-z)*.09)):1)));
  el.style.setProperty('--tm',t.toFixed(3));el.classList.toggle('chico',t<.68);
  if(Math.abs(f-FL)>.01){FL=f;map.eachLayer(l=>{if(l instanceof L.Path&&l._renderer&&l._renderer instanceof L.SVG&&l._path)l._renderer._updateStyle(l)})}
}
map.on('zoomend',tamano);tamano();
{const ft=$i('ftools');if(ft){
  const b=document.createElement('button');b.type='button';b.id='btam';b.dataset.t='Tamaño de íconos';b.setAttribute('aria-label','Tamaño de íconos');
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.500" cy="16" r="3"/><circle cx="16" cy="12" r="5.500"/></svg>';ft.appendChild(b);
  const p=document.createElement('div');p.id='tkt';p.hidden=true;
  p.innerHTML='<b>Tamaño de íconos y líneas</b><div class="f"><i style="width:9px;height:9px"></i><input type="range" min="40" max="160" step="10" aria-label="Tamaño de íconos"><i style="width:22px;height:22px"></i></div><div class="f"><label><input type="checkbox">Achicar al alejar el mapa</label><button type="button">Listo</button></div>';
  raiz.querySelector('body').appendChild(p);
  const r=p.querySelector('[type=range]'),c=p.querySelector('[type=checkbox]'),g=()=>{TAM={k:r.value/100,a:c.checked?1:0};try{localStorage.setItem('tkabi-tam',JSON.stringify(TAM))}catch(e){}tamano()};
  r.value=Math.round(TAM.k*100);c.checked=!!TAM.a;r.oninput=g;c.onchange=g;
  p.querySelector('button').onclick=()=>{p.hidden=true};
  b.onclick=()=>{p.hidden=!p.hidden;ft.hidden=true;const m=document.querySelector('[aria-controls=ftools]');if(m)m.setAttribute('aria-expanded','false')};
}}
/* los mensajes se muestran debajo del panel del track, para que uno no tape al otro */
const rec=$i('rec'),hin=$i('hint');
if(rec&&hin&&window.ResizeObserver)new ResizeObserver(()=>{hin.style.top=rec.offsetHeight?rec.offsetTop+rec.offsetHeight+8+'px':''}).observe(rec);
window.TKB={norte(){if(BRU)brujula(false);else if(LIB)libre(false)},seguir,brujula,estado:()=>({seg:SEG,ver:VER,bru:BRU,lib:LIB,giro:GIRO,ang,meta})};
})();
