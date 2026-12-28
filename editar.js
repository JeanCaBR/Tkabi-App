/* Tkabi · edición: aviso con «Deshacer» (TKSNK), nodos de áreas y líneas (TKNOD) e historial Deshacer/Rehacer del mapa (TKHIST). */
(function(){
'use strict';
if(window.TKNOD||typeof L==='undefined')return;
const st=document.createElement('style');
st.textContent=`
#tksnk{position:absolute;left:12px;right:84px;bottom:calc(60px + env(safe-area-inset-bottom) + 14px);z-index:960;display:flex;align-items:center;gap:10px;max-width:440px;background:#1d2a23;color:#fff;border-radius:14px;padding:7px 8px 7px 16px;box-shadow:0 4px 16px #0006;font:500 14.5px/1.3 system-ui,sans-serif}
#tksnk[hidden]{display:none}#tksnk span{flex:1;min-width:0;overflow-wrap:anywhere}
#tksnk button{flex:none;min-height:42px;padding:0 14px;border:0;border-radius:10px;background:#ffffff1f;color:#9fe3bd;font:700 14.5px system-ui,sans-serif;cursor:pointer}
#tksnk button:focus-visible,#tknod button:focus-visible{outline:3px solid #ff8a4c;outline-offset:1px}
#tknod{position:absolute;left:0;right:0;bottom:0;z-index:1300;background:var(--card);color:var(--ink);border-radius:20px 20px 0 0;box-shadow:0 -4px 22px #0004;padding:14px 16px calc(12px + env(safe-area-inset-bottom))}
#tknod h2{margin:0;font:700 17px/1.25 system-ui,sans-serif;overflow-wrap:anywhere}
#tknod p{margin:2px 0 12px;font:14px/1.4 system-ui,sans-serif;color:var(--mut)}
#tknod .f{display:flex;gap:8px;align-items:center}#tknod .f+.f{margin-top:10px}
#tknod button{min-height:46px;border-radius:12px;border:0;background:var(--bg);color:var(--ink);font:600 15px system-ui,sans-serif;padding:0 14px;cursor:pointer}
#tknod button:disabled{opacity:.4;cursor:default}
#tknod .i{flex:none;width:48px;padding:0;display:grid;place-items:center}#tknod svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#tknod .g{flex:1}#tknod .q:not(:disabled){color:#c92a2a}#tknod .m{background:var(--pri);color:var(--onpri);font-weight:700}
body.nodos .leaflet-interactive:not(.tkn),body.nodos .leaflet-marker-icon:not(.tkn){pointer-events:none!important}
body.nodos #bpt,body.nodos #bcarp,body.nodos #tksnk{display:none!important}
.tkn{display:grid!important;place-items:center;touch-action:none;cursor:grab}
.tkn i{display:block;width:17px;height:17px;border-radius:50%;background:#fff;border:4px solid var(--nc,#d9480f);box-shadow:0 0 0 1.5px #0009;box-sizing:border-box;transition:transform .1s}
.tkn.s i{background:#ffd43b;transform:scale(1.45)}
.tkn.md i{width:16px;height:16px;border:0;background:#fffc;color:#222;font:700 15px/15px system-ui,sans-serif;font-style:normal;text-align:center;box-shadow:0 0 0 1px #0008}`;
document.head.appendChild(st);
const DES='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 3.500 9.500 8 14M4 9.500h10a6 6 0 0 1 0 12h-3"/></svg>',REH='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 5 4.500 4.500L16 14M20 9.500H10a6 6 0 0 0 0 12h3"/></svg>';

/* ---------- aviso corto con un botón ---------- */
let sn=null,snT=0;
function aviso(t,fn){
  if(!sn){sn=document.createElement('div');sn.id='tksnk';sn.setAttribute('role','status');sn.innerHTML='<span></span><button type="button">Deshacer</button>';document.body.appendChild(sn)}
  clearTimeout(snT);if(!t){sn.hidden=true;return}
  sn.firstChild.textContent=t;sn.hidden=false;sn.lastChild.onclick=()=>{sn.hidden=true;fn()};snT=setTimeout(()=>{sn.hidden=true},8000);
}
window.TKSNK=aviso;

/* ---------- mover, agregar y quitar nodos ----------
   o: {map, pts, cerrado, color, dash, titulo, info(pts), guardar(pts), fin()} */
const MAXV=140,copia=p=>p.map(q=>q.slice());
let S=null;
function abrir(o){
  if(S)cerrar(false);
  const d=document.createElement('div');d.id='tknod';d.setAttribute('role','region');d.setAttribute('aria-label','Editar forma');
  d.innerHTML='<h2></h2><p></p><div class="f"><button type="button" class="i" data-n="des" aria-label="Deshacer">'+DES+'</button><button type="button" class="i" data-n="reh" aria-label="Rehacer">'+REH+'</button><button type="button" class="g q" data-n="qui">Quitar punto</button></div><div class="f"><button type="button" class="g" data-n="can">Cancelar</button><button type="button" class="g m" data-n="gua">Guardar</button></div>';
  document.body.appendChild(d);document.body.classList.add('nodos');
  S={o,d,p:copia(o.pts),h:[],r:[],sel:-1,f:L.layerGroup().addTo(o.map),n:L.layerGroup().addTo(o.map)};
  d.querySelector('h2').textContent=o.titulo;d.onclick=e=>{const b=e.target.closest('[data-n]');if(b)accion(b.dataset.n)};
  o.map.on('moveend',nodos);o.map.on('click',suelta);document.addEventListener('keydown',tecla);pinta();
}
function cerrar(ok){
  if(!S)return;const s=S;S=null;
  s.o.map.off('moveend',nodos);s.o.map.off('click',suelta);document.removeEventListener('keydown',tecla);s.f.remove();s.n.remove();s.d.remove();document.body.classList.remove('nodos');
  if(ok&&s.h.length)s.o.guardar(s.p);s.o.fin&&s.o.fin();
}
const tecla=e=>{if(e.key==='Escape')accion('can');else if((e.key==='Delete'||e.key==='Backspace')&&S.sel>=0)accion('qui')};
const suelta=()=>{if(S&&S.sel>=0){S.sel=-1;pinta()}};
const paso=()=>{S.h.push(copia(S.p));if(S.h.length>80)S.h.shift();S.r=[]};
function accion(a){
  if(!S)return;
  if(a==='can'){if(S.h.length&&!confirm('¿Salir sin guardar los cambios de la forma?'))return;cerrar(false)}
  else if(a==='gua')cerrar(true);
  else if(a==='des'&&S.h.length){S.r.push(S.p);S.p=S.h.pop();S.sel=-1;pinta()}
  else if(a==='reh'&&S.r.length){S.h.push(S.p);S.p=S.r.pop();S.sel=-1;pinta()}
  else if(a==='qui'&&S.sel>=0&&S.p.length>min()){paso();S.p.splice(S.sel,1);S.sel=-1;pinta()}
}
const min=()=>S.o.cerrado?3:2;
function forma(){
  S.f.clearLayers();const o=S.o,x={color:o.color,weight:4,interactive:false,dashArray:o.dash||null};
  L.polyline(o.cerrado?S.p.concat([S.p[0]]):S.p,{color:'#000',weight:7,opacity:.35,interactive:false}).addTo(S.f);
  (o.cerrado?L.polygon(S.p,Object.assign(x,{fillColor:o.color,fillOpacity:.18})):L.polyline(S.p,x)).addTo(S.f);
  texto();
}
function texto(){
  const n=S.p.length,l=S.lejos;
  S.d.querySelector('p').textContent=S.o.info(S.p)+' · '+n+' puntos. '+(l?'Acerque el mapa para ver los puntos.':S.sel>=0?'Arrástrelo para moverlo, o quítelo.':'Arrastre un punto para moverlo, o un «+» para agregar uno.');
  const b=k=>S.d.querySelector('[data-n='+k+']');b('des').disabled=!S.h.length;b('reh').disabled=!S.r.length;b('qui').disabled=S.sel<0||n<=min();b('gua').disabled=!S.h.length;
}
const pinta=()=>{nodos();forma()};
function nodos(){
  if(!S||S.mov)return;S.n.clearLayers();
  const o=S.o,m=o.map,b=m.getBounds().pad(.08),v=[];S.p.forEach((q,i)=>{if(b.contains(q))v.push(i)});
  S.lejos=v.length>MAXV;if(S.lejos){texto();return}
  const mk=(ll,i,md)=>{
    const k=L.marker(ll,{draggable:true,autoPan:true,keyboard:false,zIndexOffset:md?500:i===S.sel?2000:1000,icon:L.divIcon({className:'tkn'+(md?' md':i===S.sel?' s':''),iconSize:md?[34,34]:[44,44],html:'<i'+(md?'>+':' style="--nc:'+o.color+'">')+'</i>'})}).addTo(S.n);
    k.on('dragstart',()=>{paso();S.mov=true;if(md)S.p.splice(i,0,[ll[0],ll[1]]);S.sel=i;S.n.eachLayer(x=>{if(x!==k&&x.options.icon.options.className.includes('md'))x.getElement().style.display='none'})});
    k.on('drag',()=>{const q=k.getLatLng();S.p[i]=[q.lat,q.lng];forma()});
    k.on('dragend',()=>{S.mov=false;pinta()});
    k.on('click',e=>{L.DomEvent.stop(e);if(md){paso();S.p.splice(i,0,[ll[0],ll[1]])}S.sel=!md&&S.sel===i?-1:i;pinta()});
  };
  const px=q=>m.latLngToContainerPoint(q),n=S.p.length;
  for(let i=0;i<n;i++){
    if(i===n-1&&!o.cerrado)break;const a=S.p[i],c=S.p[(i+1)%n],h=[(a[0]+c[0])/2,(a[1]+c[1])/2];
    if(b.contains(h)&&px(a).distanceTo(px(c))>62)mk(h,i+1,true);
  }
  v.forEach(i=>mk(S.p[i],i,false));texto();
}
window.TKNOD={abrir,activo:()=>!!S,cerrar:()=>{if(!S)return false;accion('can');return true},DES,REH};

/* ---------- historial del mapa: guarda solo lo que cambió en cada paso ---------- */
if(typeof M==='undefined'||typeof TKCAR==='undefined'||typeof guardar!=='function')return;
const CL=['areas','lines','tracks','marks','carp'],TIPO={areas:'Área',lines:'Línea',tracks:'Track',marks:'Punto',carp:'Carpeta'};
let som=null,top='',P=[],R=[],mudo=false;
/* de los tracks solo se comparan sus datos y cuántos puntos tienen: son largos y sus puntos no se editan */
const firma=(k,x)=>{const y=Object.assign({},x);delete y.m;if(k==='tracks'){delete y.pts;return JSON.stringify(y)+'|'+x.pts.length}return JSON.stringify(y)};
const guarda=(k,x,s,i)=>({s,i,x:k==='tracks'?Object.assign({},x):s});
const vuelve=(k,g)=>k==='tracks'?Object.assign({},g.x):JSON.parse(g.x);
const cima=()=>JSON.stringify([M.grid||null,M.cuad||null]);
const cada=fn=>CL.forEach(k=>(M[k]||[]).forEach((x,i)=>{if(!x.rec&&x.id)fn(k,x,i)}));
function base(){som=new Map();cada((k,x,i)=>som.set(k+x.id,guarda(k,x,firma(k,x),i)));top=cima()}
const nombre=(k,g)=>{
  const x=vuelve(k,g);
  return k==='areas'?x.nom||AT[atipo(x)][0]:k==='lines'?x.nom||(lt(x)||['Línea'])[0]:k==='marks'?((SY[x.k]||['Punto'])[0]+(x.txt?' «'+x.txt+'»':'')):k==='carp'?'carpeta «'+x.nom+'»':x.nom||TIPO[k];
};
function describir(e){
  if(!e.c.length)return'cambiar la grilla';
  const q=e.c.filter(c=>c.k!=='carp'),l=q.length?q:e.c,v=l.every(c=>!c.d)?'eliminar':l.every(c=>!c.a)?'agregar':'cambiar';
  return v+' '+(l.length===1?nombre(l[0].k,l[0].d||l[0].a):l.length+' dibujos');
}
function anotar(){
  if(mudo||!som)return;const c=[],v=new Set();
  cada((k,x,i)=>{const q=k+x.id,s=firma(k,x),a=som.get(q);v.add(q);if(!a||a.s!==s){const d=guarda(k,x,s,i);c.push({k,id:x.id,a:a||null,d});som.set(q,d)}else a.i=i});
  [...som.keys()].forEach(q=>{if(!v.has(q)){const k=CL.find(z=>q.startsWith(z));c.push({k,id:q.slice(k.length),a:som.get(q),d:null});som.delete(q)}});
  const t=cima(),g=t!==top?[top,t]:null;top=t;if(!c.length&&!g)return;
  P.push({c,g});if(P.length>60)P.shift();R=[];
  const x=c.filter(z=>!z.d);
  if(x.length||(g&&g[1].startsWith('[null')&&!g[0].startsWith('[null')))aviso(x.length?(x.length===1?mayus(nombre(x[0].k,x[0].a))+': eliminado':x.length+' elementos eliminados'):'Grilla eliminada',deshacer);else aviso('');
}
const mayus=t=>t.charAt(0).toUpperCase()+t.slice(1);
function aplicar(e,ha){
  const l=e.c.slice().sort((x,y)=>((x[ha]||x.a||x.d).i)-((y[ha]||y.a||y.d).i));
  l.forEach(c=>{
    const A=M[c.k],i=A.findIndex(x=>x.id===c.id),g=c[ha];
    if(!g){if(i>=0)A.splice(i,1);return}
    const n=vuelve(c.k,g);
    if(i>=0){const x=A[i];Object.keys(x).forEach(q=>{delete x[q]});Object.assign(x,n)}else A.splice(Math.min(g.i,A.length),0,n);
  });
  if(e.g){const t=JSON.parse(e.g[ha==='a'?0:1]);M.grid=t[0];if(t[1])M.cuad=t[1];else delete M.cuad}
  map.closePopup();callado(()=>guardar());pintar();
}
function callado(fn){mudo=true;try{fn()}finally{mudo=false}base()}
function deshacer(){const e=P.pop();if(!e)return false;aviso('');aplicar(e,'a');R.push(e);toast('Se deshizo: '+describir(e),2200);refrescar();return true}
function rehacer(){const e=R.pop();if(!e)return false;aviso('');aplicar(e,'d');P.push(e);toast('Se rehízo: '+describir(e),2200);refrescar();return true}
const refrescar=()=>dispatchEvent(new Event('tkhist'));
/* un punto nuevo que se cancela no queda en el historial */
function quitarNuevo(x){const i=M.marks.indexOf(x);if(i>=0)M.marks.splice(i,1);callado(()=>guardar());P=P.filter(e=>!(e.c.length&&e.c.every(c=>c.id===x.id)));pintar()}
/* el nombre que se pone al crear un punto cuenta como parte del mismo paso */
function unirUltimos(x){const b=P[P.length-1],a=P[P.length-2];if(a&&b&&a.c.length===1&&b.c.length===1&&a.c[0].id===x.id&&b.c[0].id===x.id&&!a.c[0].a){a.c[0].d=b.c[0].d;P.pop()}}
window.TKHIST={base,anotar,deshacer,rehacer,quitarNuevo,unirUltimos,hay:()=>[P.length?describir(P[P.length-1]):'',R.length?describir(R[R.length-1]):'']};
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||S||e.target.closest('input,textarea,select,dialog'))return;const k=e.key.toLowerCase();
  if(k==='z'&&!e.shiftKey){e.preventDefault();$('#bu').click()}else if(k==='y'||(k==='z'&&e.shiftKey)){e.preventDefault();$('#br').click()}
});
base();
/* fotos de lo eliminado: se conservan mientras se pueda deshacer y se borran al volver a abrir el mapa */
setTimeout(()=>{
  let l=[];try{l=JSON.parse(localStorage.getItem(KFP)||'[]')}catch(e){}if(!l.length)return;
  const us=new Set(M.marks.concat(M.areas).flatMap(x=>TKF.lista(x)));l.forEach(i=>{if(!us.has(i))fborra(i)});localStorage.removeItem(KFP);
},3500);
})();
