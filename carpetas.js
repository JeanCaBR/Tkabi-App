/* Tkabi · carpetas del mapa (Mapa General y mapa de cada proyecto).
   Datos en el mapa: M.carp=[{id,nom,pa}] y, en cada dibujo, «cp» (carpeta; vacío = Sin carpeta) e «id».
   Lo que solo es de esta pantalla (carpetas abiertas, dibujos ocultos, carpeta de destino) se guarda aparte y no afecta informes ni descargas. */
(function(){
'use strict';
if(window.TKCAR)return;
const CL=['areas','lines','tracks','marks'],SIN='Sin carpeta',DIAS=180*864e5;
const nid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const h32=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)};
const orden=(a,b)=>String(a.nom).localeCompare(String(b.nom),'es',{numeric:true,sensitivity:'base'});

/* ---------- datos ---------- */
function norm(m){
  m=m||{};CL.forEach(k=>{if(!Array.isArray(m[k]))m[k]=[]});
  if(!Array.isArray(m.carp))m.carp=[];
  const vis=new Set();
  m.carp=m.carp.filter(c=>c&&c.id&&!vis.has(c.id)&&vis.add(c.id));
  const por=new Map(m.carp.map(c=>[c.id,c]));
  m.carp.forEach(c=>{
    if(!c.pa||!por.has(c.pa))c.pa='';
    const v=new Set([c.id]);let p=c.pa;while(p){if(v.has(p)){c.pa='';break}v.add(p);p=por.get(p).pa;if(p&&!por.has(p))p=''}
  });
  const ids=new Set(m.carp.map(c=>c.id));
  CL.forEach(k=>m[k].forEach(x=>{
    /* los dibujos anteriores no tenían identificador: se calcula del contenido para que siempre dé el mismo */
    let i=x.id||k[0]+'_'+h32(JSON.stringify(k==='marks'?[x.k,x.lat,x.lng,x.txt]:[x.t||x.t0,x.pts])),n=2;
    const b=i;while(ids.has(i))i=b+'_'+(n++);
    x.id=i;ids.add(i);
    /* «c» es el color en líneas y áreas personalizadas; la versión de prueba 0.9 guardaba ahí la carpeta */
    if(x.cp===undefined&&por.has(x.c)){x.cp=x.c;delete x.c}else if(x.c==='')delete x.c;
    if(!x.cp||!por.has(x.cp))x.cp='';
  }));
  return m;
}
const hijas=(m,id)=>m.carp.filter(c=>(c.pa||'')===id).sort(orden);
const carpeta=(m,id)=>m.carp.find(c=>c.id===id)||null;
function ruta(m,id){const o=[];let c=carpeta(m,id),n=0;while(c&&n++<60){o.unshift(c.nom);c=carpeta(m,c.pa)}return o.join(' / ')}
function dentro(m,id){const s=new Set([id]);let n;do{n=s.size;m.carp.forEach(c=>{if(s.has(c.pa))s.add(c.id)})}while(s.size>n);return s}
const vacio=m=>!m||!(CL.some(k=>(m[k]||[]).length)||(m.carp||[]).length||m.grid||m.cuad);

/* une dos copias del Mapa General (por ejemplo celular y computadora): de cada dibujo queda el cambio más reciente */
function unir(a,b){
  const J=x=>JSON.parse(JSON.stringify(x||{}));a=norm(J(a));b=norm(J(b));
  const lim=Date.now()-DIAS,del={};
  [a.del,b.del].forEach(d=>{Object.keys(d||{}).forEach(i=>{if(d[i]>lim)del[i]=Math.max(del[i]||0,d[i])})});
  const nuevo=(b.mt||0)>(a.mt||0)?b:a,o=Object.assign({},b,a);
  ['grid','cuad'].forEach(k=>{o[k]=nuevo[k]===undefined?null:nuevo[k]});o.mt=nuevo.mt||0;
  CL.concat('carp').forEach(k=>{
    const m=new Map();a[k].concat(b[k]).forEach(x=>{const y=m.get(x.id);if(!y||(x.m||0)>(y.m||0))m.set(x.id,x)});
    o[k]=[...m.values()].filter(x=>!(del[x.id]>=(x.m||0)&&del[x.id]));
  });
  o.del=del;return norm(o);
}
/* lo que se sube a la cuenta: sin el track que se está grabando en este dispositivo */
const subible=m=>Object.assign({},m,{tracks:(m.tracks||[]).filter(t=>!t.rec)});

/* parte del mapa: ids = dibujos y carpetas elegidos */
function parte(m,ids,extra){
  const o={capa:m.capa},cs=new Set();
  CL.forEach(k=>{o[k]=m[k].filter(x=>ids.has(x.id)&&!x.rec);o[k].forEach(x=>cs.add(x.cp))});
  m.carp.forEach(c=>{if(ids.has(c.id))cs.add(c.id)});
  [...cs].forEach(i=>{let c=carpeta(m,i),n=0;while(c&&n++<60){cs.add(c.id);c=carpeta(m,c.pa)}});
  o.carp=m.carp.filter(c=>cs.has(c.id));
  o.grid=extra?m.grid||null:null;o.cuad=extra?m.cuad||null:null;return o;
}
/* pega una parte en otro mapa con identificadores nuevos; devuelve los pares de fotos por copiar */
function pegar(dst,p,envoltura){
  norm(dst);p=norm(JSON.parse(JSON.stringify(p)));
  const map={},fotos=[],t=Date.now();let raiz='';
  if(envoltura){
    const y=dst.carp.find(c=>!c.pa&&c.nom===envoltura);
    if(y)raiz=y.id;else{raiz=nid('c');dst.carp.push({id:raiz,nom:envoltura,pa:'',m:t})}
  }
  p.carp.forEach(c=>{map[c.id]=nid('c')});
  p.carp.forEach(c=>dst.carp.push({id:map[c.id],nom:c.nom,pa:c.pa?map[c.pa]:raiz,m:t}));
  CL.forEach(k=>p[k].forEach(x=>{
    x.id=nid(k[0]);x.cp=x.cp?map[x.cp]:raiz;x.m=t;delete x.rec;delete x.estado;
    if(x.foto&&!x.fotos)x.fotos=[x.foto];delete x.foto;
    if(x.fotos)x.fotos=x.fotos.filter(Boolean).map(f=>{const n=nid('f');fotos.push([f,n]);return n});
    dst[k].push(x);
  }));
  norm(dst);return fotos;
}
/* copia (con sus fotos) una parte del mapa «de» al mapa del proyecto «a» */
function copiarA(de,a,p,envoltura){
  let dst={};try{dst=JSON.parse(TKP.leerForm(a,'mapa-incendio')||'null')||{}}catch(e){}
  if(Array.isArray(dst))dst={areas:dst};
  const f=pegar(dst,p,envoltura);
  return TKP.copiarFotos(de,a,f).catch(()=>0).then(()=>{TKP.escribirForm(a,'mapa-incendio',JSON.stringify(dst))});
}
/* ¿hay un track grabándose en otro mapa? (solo puede grabarse uno a la vez) */
function trackEnOtro(){
  const yo=TKP.act().id,l=TKP.lista().concat([{id:TKP.gen(),nom:'Mapa General'}]);
  for(const p of l){if(p.id===yo)continue;const s=TKP.leerForm(p.id,'mapa-incendio');if(s&&s.includes('"rec":true'))return p.nom}
  return '';
}
const API=window.TKCAR={norm,unir,subible,vacio,parte,pegar,copiarA,ruta,hijas,trackEnOtro,CL};

/* ================= pantalla del mapa ================= */
let ui={oc:{},ab:{},dest:''},UK='',GEN=false,snap=null,top0='';
const guardarUI=()=>{try{localStorage.setItem(UK,JSON.stringify(ui))}catch(e){}};
const txt=x=>{const m=x.m;delete x.m;const j=JSON.stringify(x);if(m!==undefined)x.m=m;return j};
const topj=m=>JSON.stringify([m.grid||null,m.cuad||null]);
API.cargar=m=>{
  const a=TKP.act();GEN=!!a.gen;UK='tkabi-carp:'+a.id;
  try{ui=Object.assign(ui,JSON.parse(localStorage.getItem(UK)||'{}'))}catch(e){}
  norm(m);
  if(GEN){snap=new Map();CL.concat('carp').forEach(k=>m[k].forEach(x=>snap.set(x.id,txt(x))));top0=topj(m)}
};
/* resumen del contenido, para saber si dos copias del mapa son iguales */
API.firma=m=>{const s=subible(m),x=CL.concat('carp').flatMap(k=>(s[k]||[]).map(y=>y.id+'|'+(y.m||0)+'|'+h32(JSON.stringify(Object.keys(y).filter(q=>q!=='m').sort().map(q=>[q,y[q]]))))).sort().join('\n');return h32(x+topj(m)+Object.keys(m.del||{}).sort().join())};
/* reemplaza el mapa abierto por «u» sin perder lo que esté en uso: los dibujos conservados son los mismos objetos */
API.aplicar=u=>{
  CL.concat('carp').forEach(k=>{
    const v=new Map(M[k].map(x=>[x.id,x]));
    const l=u[k].map(x=>{const o=v.get(x.id);if(!o)return x;if(!o.rec){Object.keys(o).forEach(q=>{delete o[q]});Object.assign(o,x)}return o});
    const g=k==='tracks'&&REC&&REC.t;if(g&&!l.includes(g))l.push(g);M[k]=l;
  });
  M.grid=u.grid;M.cuad=u.cuad;M.mt=u.mt;M.del=u.del;
  snap=new Map();CL.concat('carp').forEach(k=>M[k].forEach(x=>snap.set(x.id,txt(x))));top0=topj(M);
  try{localStorage.setItem(KEY,JSON.stringify(M))}catch(e){}if(window.TKHIST)TKHIST.base();pintar();
};
const dest=m=>ui.dest&&carpeta(m,ui.dest)?ui.dest:'';
/* antes de guardar: a lo nuevo se le pone identificador y carpeta; en el Mapa General se anota qué cambió y qué se borró */
API.marcar=m=>{
  if(!m.carp)m.carp=[];
  CL.forEach(k=>m[k].forEach(x=>{if(!x.id)x.id=nid(k[0]);if(x.cp===undefined)x.cp=dest(m)}));
  if(window.TKDRV)TKDRV.programar();
  if(!GEN||!snap)return;
  if(window.TKDRIVE)TKDRIVE.programar();
  const t=Date.now(),v=new Set();if(!m.del)m.del={};
  CL.concat('carp').forEach(k=>m[k].forEach(x=>{const j=txt(x);v.add(x.id);if(snap.get(x.id)!==j){x.m=t;snap.set(x.id,j)}if(m.del[x.id])delete m.del[x.id]}));
  [...snap.keys()].forEach(i=>{if(!v.has(i)){m.del[i]=t;snap.delete(i)}});
  const q=topj(m);if(q!==top0){m.mt=t;top0=q}
};
API.oculto=x=>{
  if(ui.oc[x.id])return true;if(!x.cp)return!!ui.oc['-'];
  let c=carpeta(M,x.cp),n=0;while(c&&n++<60){if(ui.oc[c.id])return true;c=carpeta(M,c.pa)}return false;
};
API.destino=()=>{const d=dest(M);return d?carpeta(M,d).nom:SIN};

API.iniciar=()=>{
const st=document.createElement('style');
st.textContent=`
#bcarp{position:absolute;left:10px;top:56px;z-index:890;display:flex;align-items:center;gap:7px;min-height:44px;padding:0 15px 0 11px;border:0;border-radius:22px;background:var(--card);color:var(--pri);font:700 14px system-ui,sans-serif;box-shadow:0 1px 6px #0006;cursor:pointer}
#bcarp svg,#carp svg,#cdl svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.leaflet-top.leaflet-left{margin-top:58px}
#cvel{position:absolute;inset:0;background:#0006;z-index:1400}#cvel[hidden]{display:none}
#carp{position:absolute;left:0;top:0;bottom:0;width:min(88vw,370px);z-index:1500;background:var(--card);color:var(--ink);display:flex;flex-direction:column;box-shadow:2px 0 16px #0006;transition:transform .18s ease-out,visibility 0s;padding-bottom:env(safe-area-inset-bottom)}
#carp.cz{transform:translateX(-104%);visibility:hidden;transition:transform .18s ease-in,visibility 0s .18s}
#carp .ch{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;border-bottom:1px solid var(--line)}
#carp .ch h2{flex:1;margin:0;font-size:19px}
#carp .ib{flex:none;display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:var(--mut);cursor:pointer;padding:0}
#carp .ib:hover{background:var(--bg)}
#carp .cn{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;font-size:14px;color:var(--mut);background:var(--bg)}
#carp .cn span{flex:1;min-width:0;line-height:1.25}#carp .cn b{display:block;color:var(--ink);font-size:15.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cbt{min-height:42px;padding:0 13px;border:2px solid var(--pri);border-radius:10px;background:transparent;color:var(--pri);font:700 14px system-ui,sans-serif;cursor:pointer}
.cbt.m{background:var(--pri);color:var(--onpri)}.cbt.d{border-color:#c92a2a;color:#c92a2a}.cbt:disabled{opacity:.45;cursor:default}
#carp .cn .cbt{min-height:38px;border-width:1.5px}
#ctree{flex:1;overflow:auto;padding:4px 0 12px;-webkit-overflow-scrolling:touch}
.cf{display:flex;align-items:center;min-height:46px;padding-right:2px}
.cf .nm{all:unset;box-sizing:border-box;flex:1;min-width:0;min-height:46px;display:flex;align-items:center;gap:8px;cursor:pointer;padding:3px 2px}
.cf .nm span{min-width:0}.cf .nm b,.cf .nm small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cf .nm b{font-size:15.5px;font-weight:600}.cf .nm small{font-size:12.5px;color:var(--mut)}
.cf.fo .nm b{font-weight:700}.cf.fo .nm svg{color:#d9920a}.cf.aq .nm{background:var(--sel);border-radius:8px}
.cf .cv{transition:transform .12s}.cf .cv.ab{transform:rotate(90deg)}.cf .ib.hu{visibility:hidden}
.cf.oc .nm{opacity:.45}
.cf input[type=checkbox]{flex:none;width:22px;height:22px;margin:0 11px;accent-color:var(--pri)}
.cf .mu{flex:none;width:24px;height:24px;display:grid;place-items:center}.cf .mu i{display:block;box-sizing:border-box}
.cf .mu .sw{transform:scale(.72)}
.cva{padding:6px 14px 8px;color:var(--mut);font-size:14px}
.cvz{padding:26px 20px;color:var(--mut);font-size:15px;text-align:center}
#cbar{border-top:1px solid var(--line);padding:9px 12px;display:grid;grid-template-columns:1fr 1fr;gap:8px}
#cbar p{grid-column:1/-1;margin:0;font-size:14px;color:var(--mut)}#cbar .w{grid-column:1/-1}
#cbar .drv{border-top:1px solid var(--line);padding-top:8px}#cbar .drv b{font-size:15px}#cbar .drv p{margin:1px 0 7px}#cbar .drv .mal{color:#c92a2a}#cbar .drv .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#cbar details{grid-column:1/-1;font-size:14px;color:var(--mut)}#cbar summary{cursor:pointer;min-height:36px;display:flex;align-items:center;font-weight:700;color:var(--ink)}#cbar details p{margin:0 0 8px}#cbar details .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#carp button:focus-visible,#bcarp:focus-visible,#cdl button:focus-visible{outline:3px solid var(--acc);outline-offset:-2px}
dialog#cdl{width:min(92vw,400px);max-height:86vh;overflow:auto;border:0;border-radius:16px;padding:16px;background:var(--card);color:var(--ink)}dialog#cdl::backdrop{background:#0008}
#cdl h2{margin:0 0 4px;font-size:19px;overflow-wrap:anywhere}#cdl p{margin:0 0 10px;font-size:14.5px;color:var(--mut)}
#cdl .op{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:11px;width:100%;min-height:48px;padding:4px 10px;border-radius:10px;font-size:16px;cursor:pointer;overflow-wrap:anywhere}
#cdl .op:hover{background:var(--bg)}#cdl .op.d{color:#c92a2a}#cdl .op.on{background:var(--sel);font-weight:700}#cdl .op svg{color:var(--mut)}#cdl .op.d svg{color:inherit}#cdl .op.fo svg{color:#d9920a}
#cdl .x{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
#cdl label{display:flex;gap:10px;align-items:center;min-height:44px;font-size:15px}#cdl label input[type=checkbox]{width:22px;height:22px}
#cdl select{flex:1;min-height:44px;font:16px system-ui,sans-serif;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);padding:0 8px}
.cdd{display:flex;align-items:center;gap:6px;max-width:100%;min-height:36px;margin:0 0 6px;padding:0 10px;border:1.5px solid var(--line);border-radius:99px;background:var(--bg);color:var(--ink);font:600 13px system-ui,sans-serif;cursor:pointer}
.cdd svg{width:18px;height:18px;fill:none;stroke:#d9920a;stroke-width:2;stroke-linejoin:round;flex:none}.cdd span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(prefers-reduced-motion:reduce){#carp,.cf .cv{transition:none!important}}`;
document.head.appendChild(st);
const I={
  carp:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',mas:'<path d="M12 5v14M5 12h14"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',cv:'<path d="m9 6 6 6-6 6"/>',
  ojo:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',noj:'<path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.200 7.800A16 16 0 0 0 2.500 12s3.500 6.500 9.500 6.500a9 9 0 0 0 3.800-.8"/>',
  pun:'<circle cx="12" cy="5" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="12" cy="19" r="1.300"/>',ed:'<path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16z"/>',mov:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13h6M12.500 10.500 15 13l-2.500 2.500"/>',
  cop:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',exp:'<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M4 18v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1"/>',del:'<path d="M4 7h16M9 7V4.500h6V7M6.500 7l.8 13h9.400l.8-13"/>',aqu:'<path d="M12 21s7-6 7-11.500a7 7 0 0 0-14 0C5 15 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>',ver:'<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.300-4.300"/>'
};
const ic=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+I[k]+'</svg>';
document.body.insertAdjacentHTML('beforeend','<button type="button" id="bcarp" aria-expanded="false" aria-controls="carp">'+ic('carp')+'<span>Directorio</span></button><div id="cvel" hidden></div><aside id="carp" class="cz" aria-label="Directorio del mapa"><div class="ch"><h2>Directorio</h2><button type="button" class="cbt m" data-x="nueva">+ Carpeta</button><button type="button" class="ib" data-x="cerrar" aria-label="Cerrar directorio">'+ic('x')+'</button></div><div class="cn"><span>Lo nuevo se guarda en<b id="cdn"></b></span><button type="button" class="cbt" data-x="dest">Cambiar</button></div><div id="ctree"></div><div id="cbar"></div></aside><dialog id="cdl"></dialog><input type="file" id="ccop" hidden>');
const P=$('#carp'),TR=$('#ctree'),BR=$('#cbar'),D=$('#cdl');let abierto=false,sel=null;
function abrir(v){
  if(v===abierto)return;abierto=v;P.classList.toggle('cz',!v);$('#cvel').hidden=!v;$('#bcarp').setAttribute('aria-expanded',String(v));
  if(v){map.closePopup();render();if(GEN&&window.TKDRIVE&&sesion())TKDRIVE.preparar()}else{sel=null}
}
API.cerrar=()=>{if(D.open){D.close();return true}if(abierto){if(sel){sel=null;render()}else abrir(false);return true}return false};
$('#bcarp').onclick=()=>{if(mode){toast('Termine el dibujo antes de abrir el directorio',2500);return}abrir(true)};
$('#cvel').onclick=()=>abrir(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&abierto&&!D.open)API.cerrar()});

/* ---------- árbol ---------- */
const nArea=()=>{const n={},o={};M.areas.forEach(a=>{const k=atipo(a);n[k]=(n[k]||0)+1;o[a.id]=AT[k][0]+' '+n[k]});return o};
let NA={};
const TIPO={areas:'Área',lines:'Línea',tracks:'Track',marks:'Punto'};
const nombre=(k,x)=>k==='areas'?(x.nom||NA[x.id]):k==='lines'?(x.nom||(lt(x)||['Línea'])[0]):k==='tracks'?(x.nom||'Track'):(x.txt||(SY[x.k]||['Punto'])[0]);
const detalle=(k,x)=>k==='areas'?AT[atipo(x)][0]+' · '+f(ha(x.pts),2)+' ha':k==='lines'?(lt(x)||['Línea'])[0]+' · '+fmtD(lenL(x.pts)):k==='tracks'?'Track · '+fmtD(tdist(x.pts)):(SY[x.k]||['Punto'])[0]+(TKF.lista(x).length?' · '+TKF.lista(x).length+' foto'+(TKF.lista(x).length>1?'s':''):'');
function muestra(k,x){
  if(k==='areas'){const c=x.color||AT[atipo(x)][1];return'<i style="width:19px;height:16px;border:2.500px solid '+c+';background:'+c+'55;border-radius:3px"></i>'}
  if(k==='lines'){const t=lt(x);return'<i style="width:21px;height:7px;border-radius:4px;border:1px solid #0007;background:'+(t?t[1]:'#888')+'"></i>'}
  if(k==='tracks')return'<i style="width:21px;height:5px;border-radius:3px;background:#1d6fd8;box-shadow:0 0 0 1px #0004"></i>';
  const s=SY[x.k];return s?'<span class="sw '+s[1]+'" style="background:'+(x.color||s[2])+(s[1]==='tx'?';color:#111':'')+'">'+(s[1]==='cp'?'—':insig(x.k,20))+'</span>':'';
}
const todos=()=>CL.flatMap(k=>M[k].filter(x=>!x.rec).map(x=>({k,x})));
const buscar=id=>{for(const k of CL){const x=M[k].find(y=>y.id===id);if(x)return{k,x}}return null};
const cuenta=ids=>todos().filter(o=>ids.has(o.x.cp||'')).length;
const mas=(n,s)=>n+' '+s+(n===1?'':'s');
function idsDe(id){ /* la carpeta con todo lo de adentro; '-' = lo que no tiene carpeta */
  const s=new Set();if(id==='-'){todos().forEach(o=>{if(!o.x.cp)s.add(o.x.id)});return s}
  const c=dentro(M,id);c.forEach(i=>s.add(i));todos().forEach(o=>{if(o.x.cp&&c.has(o.x.cp))s.add(o.x.id)});return s;
}
function fila(o,niv,ocP){
  const x=o.x,oc=!!ui.oc[x.id];
  return'<div class="cf'+(oc||ocP?' oc':'')+'" style="padding-left:'+(26+niv*18)+'px" data-i="'+esc(x.id)+'">'
   +(sel?'<input type="checkbox" data-s="'+esc(x.id)+'"'+(sel.has(x.id)?' checked':'')+' aria-label="Elegir '+esc(nombre(o.k,x))+'">':'<button type="button" class="ib" data-x="ojo" aria-label="'+(oc?'Mostrar ':'Ocultar ')+esc(nombre(o.k,x))+'">'+ic(oc?'noj':'ojo')+'</button>')
   +'<button type="button" class="nm" data-x="ir"><span class="mu">'+muestra(o.k,x)+'</span><span><b>'+esc(nombre(o.k,x))+'</b><small>'+esc(detalle(o.k,x))+'</small></span></button>'
   +(sel?'':'<button type="button" class="ib" data-x="mi" aria-label="Opciones de '+esc(nombre(o.k,x))+'">'+ic('pun')+'</button>')+'</div>';
}
function rama(id,nom,niv,T,ocP){
  const fijo=id==='-',sub=fijo?[]:hijas(M,id),it=T.filter(o=>(o.x.cp||'-')===id),ab=!!ui.ab[id],oc=!!ui.oc[id],n=fijo?it.length:cuenta(dentro(M,id));
  const todo=idsDe(id),el=sel?[...todo].filter(i=>sel.has(i)).length:0;
  let h='<div class="cf fo'+(oc||ocP?' oc':'')+((dest(M)||'-')===id?' aq':'')+'" style="padding-left:'+(niv*18)+'px" data-f="'+esc(id)+'">'
   +'<button type="button" class="ib'+(sub.length||it.length?'':' hu')+'" data-x="ab" aria-label="'+(ab?'Cerrar ':'Abrir ')+esc(nom)+'" aria-expanded="'+ab+'"><span class="cv'+(ab?' ab':'')+'" style="display:grid">'+ic('cv')+'</span></button>'
   +(sel?'<input type="checkbox" data-s="f:'+esc(id)+'"'+(el&&el===todo.size?' checked':'')+(el&&el<todo.size?' data-m="1"':'')+(todo.size?'':' disabled')+' aria-label="Elegir la carpeta '+esc(nom)+'">':'<button type="button" class="ib" data-x="ojo" aria-label="'+(oc?'Mostrar ':'Ocultar ')+esc(nom)+'">'+ic(oc?'noj':'ojo')+'</button>')
   +'<button type="button" class="nm" data-x="ab">'+ic('carp')+'<span><b>'+esc(nom)+'</b><small>'+(n?mas(n,'dibujo'):'Vacía')+(sub.length?' · '+mas(sub.length,'carpeta'):'')+'</small></span></button>'
   +(sel?'':'<button type="button" class="ib" data-x="mf" aria-label="Opciones de '+esc(nom)+'">'+ic('pun')+'</button>')+'</div>';
  if(ab)h+=sub.map(c=>rama(c.id,c.nom,niv+1,T,ocP||oc)).join('')+it.map(o=>fila(o,niv+1,ocP||oc)).join('');
  return h;
}
function render(){
  if(!abierto)return;NA=nArea();const T=todos();
  $('#cdn').textContent=API.destino();
  const y=TR.scrollTop;
  TR.innerHTML=hijas(M,'').map(c=>rama(c.id,c.nom,0,T,false)).join('')+rama('-',SIN,0,T,false)
   +(M.carp.length||T.length?'':'<div class="cvz">Cree carpetas para ordenar sus datos, por ejemplo por zona, año o tipo de trabajo. Dentro de una carpeta puede crear otras.</div>');
  TR.querySelectorAll('[data-m]').forEach(i=>{i.indeterminate=true});TR.scrollTop=y;
  if(sel){
    const n=T.filter(o=>sel.has(o.x.id)).length,v=!sel.size;
    BR.innerHTML='<p>'+(v?'Marque lo que quiere exportar.':n?mas(n,'dibujo')+' elegido'+(n===1?'':'s'):'Carpetas vacías elegidas')+'</p>'
     +'<button type="button" class="cbt m" data-x="sexp"'+(n?'':' disabled')+'>Exportar</button><button type="button" class="cbt" data-x="scan">Cancelar</button>';
  }else{
    BR.innerHTML='<button type="button" class="cbt m w" data-x="exp"'+(T.length?'':' disabled')+'>Exportar…</button>'
     +(GEN&&window.TKDRIVE?drive():'')+(GEN?'<details'+(render.cs?' open':'')+'><summary>Copia en un archivo</summary><p>Un solo archivo con todo el Mapa General y sus fotos. Puede guardarlo donde quiera, por ejemplo en OneDrive o Dropbox, y abrirlo en otro dispositivo.</p><div class="g"><button type="button" class="cbt" data-x="cgu">Guardar copia</button><button type="button" class="cbt" data-x="cab">Abrir copia</button></div></details>':'');
    const d=BR.querySelector('details:not(.dr)');if(d)d.addEventListener('toggle',()=>{render.cs=d.open});
  }
}
const sesion=()=>{try{return localStorage.getItem('tkabi-nube')==='1'}catch(e){return false}};
function drive(){
  const i=TKDRIVE.info();
  if(!sesion())return'<p class="w">Para sincronizar con su Google Drive, inicie sesión en Tkabi.</p>';
  return'<div class="w drv"><b>Google Drive</b><p'+(i.mal?' class="mal"':'')+'>'+esc(i.on?i.txt||'Conectado':'Guarde su Mapa General en su propio Drive y véalo en todos sus dispositivos. Tkabi solo puede ver los archivos que él mismo crea.')+'</p><div class="g">'
   +(i.on?'<button type="button" class="cbt" data-x="dsi"'+(i.ocupado?' disabled':'')+'>Sincronizar</button><button type="button" class="cbt" data-x="dsa">Desconectar</button>':'<button type="button" class="cbt m w" data-x="dsi"'+(i.ocupado?' disabled':'')+'>Conectar Google Drive</button>')+'</div></div>';
}
API.refrescar=()=>{render()};
const cambio=()=>{guardar();pintar()}; /* pintar() vuelve a dibujar este panel */

/* ---------- ventanas pequeñas ---------- */
function ventana(h,on){
  D.innerHTML=h;D.onclick=e=>{if(e.target===D){D.close();return}const b=e.target.closest('button[data-v]');if(!b)return;if(b.dataset.v==='x'){D.close();return}on(b.dataset.v,b)};
  if(!D.open)D.showModal();
}
const op=(v,i,t,c)=>'<button type="button" class="op'+(c?' '+c:'')+'" data-v="'+esc(v)+'">'+ic(i)+'<span>'+esc(t)+'</span></button>';
const PIE='<div class="x"><button type="button" class="cbt" data-v="x">Cancelar</button></div>';
function elegirCarpeta(tit,no,act,fn){
  const lista=(pa,n)=>hijas(M,pa).filter(c=>!no.has(c.id)).map(c=>'<div style="padding-left:'+n*18+'px">'+op('c:'+c.id,'carp',c.nom,'fo'+(act===c.id?' on':''))+'</div>'+lista(c.id,n+1)).join('');
  const pinta=()=>ventana('<h2>'+esc(tit)+'</h2>'+op('c:','carp',SIN,'fo'+(act===''?' on':''))+lista('',0)+op('n','mas','Nueva carpeta…')+PIE,v=>{
    if(v==='n'){const c=crear('');if(c){D.close();fn(c)}return}
    D.close();fn(v.slice(2))});
  pinta();
}
function crear(pa){
  const n=(prompt(pa?'Nombre de la carpeta dentro de «'+carpeta(M,pa).nom+'»':'Nombre de la carpeta','')||'').trim().slice(0,60);if(!n)return'';
  if(M.carp.some(c=>(c.pa||'')===pa&&c.nom.toLowerCase()===n.toLowerCase())){alert('Ya existe una carpeta «'+n+'» en ese lugar.');return''}
  const c={id:nid('c'),nom:n,pa};M.carp.push(c);if(pa)ui.ab[pa]=1;guardarUI();cambio();return c.id;
}
API.elegirDestino=()=>elegirCarpeta('¿Dónde guardar lo nuevo?',new Set(),dest(M),id=>{ui.dest=id;guardarUI();panel();render();if(typeof TKW!=='undefined'&&TKW)recRender()});
/* elementos principales de lo elegido (lo que está dentro de una carpeta elegida se mueve con ella) */
function mover(ids){
  const no=new Set();M.carp.forEach(c=>{if(ids.has(c.id))dentro(M,c.id).forEach(i=>no.add(i))});
  elegirCarpeta('Mover a…',no,null,d=>{
    M.carp.forEach(c=>{if(ids.has(c.id)&&!ids.has(c.pa))c.pa=d});
    todos().forEach(o=>{if(ids.has(o.x.id)&&!(o.x.cp&&ids.has(o.x.cp)))o.x.cp=d});
    if(d)ui.ab[d]=1;guardarUI();sel=null;cambio();toast('Movido a «'+(d?carpeta(M,d).nom:SIN)+'»',2500);
  });
}
function copiar(ids){
  const yo=TKP.act().id,l=(GEN?[]:[{id:TKP.gen(),nom:'Mapa General'}]).concat(TKP.lista().filter(p=>p.id!==yo));
  const ho=GEN?'Se copia al mapa del proyecto; aquí se conserva igual.':'Se copia al otro mapa; aquí se conserva igual.';
  if(!l.length){toast('Todavía no hay otro mapa a donde copiar',3000);return}
  ventana('<h2>Copiar a…</h2><p>'+ho+'</p>'+l.map(p=>op(p.id,p.id===TKP.gen()?'ver':'carp',p.nom)).join('')+PIE,v=>{
    const p=l.find(x=>x.id===v),aG=v===TKP.gen();D.close();
    /* al Mapa General llega dentro de una carpeta con el nombre del proyecto, para saber de dónde salió */
    API.copiarA(yo,v,parte(M,ids,false),aG?TKP.act().nom:'').then(()=>{sel=null;render();toast('Copiado a «'+p.nom+'»',3000)}).catch(()=>alert('No se pudo copiar. Puede que no quede espacio en el dispositivo.'));
  });
}
function borrar(ids){
  const g=typeof REC!=='undefined'&&REC?REC.t:null;
  CL.forEach(k=>{M[k]=M[k].filter(x=>{if(!ids.has(x.id)||x===g)return true;TKF.lista(x).forEach(fdel);return false})});
  M.carp=M.carp.filter(c=>!ids.has(c.id));norm(M);sel=null;cambio();
}
function eliminar(ids){
  const n=todos().filter(o=>ids.has(o.x.id)).length,cs=M.carp.filter(c=>ids.has(c.id)).length;
  if(confirm('¿Eliminar '+[cs?mas(cs,'carpeta'):'',n?mas(n,'dibujo'):''].filter(Boolean).join(' y ')+'?\n\nPuede recuperarlo con «Deshacer» mientras no cierre el mapa.'))borrar(ids);
}
/* nombre de lo que se exporta: la carpeta elegida que contiene todo; si no la hay, la última carpeta en común; si no, el mapa */
function tituloDe(ids){
  const ruta=i=>{const r=[];let c=carpeta(M,i),n=0;while(c&&n++<60){r.unshift(c);c=carpeta(M,c.pa)}return r};
  const rs=todos().filter(o=>ids.has(o.x.id)).map(o=>ruta(o.x.cp));if(!rs.length)return'';
  let com=rs[0];rs.forEach(r=>{let i=0;while(i<com.length&&i<r.length&&com[i]===r[i])i++;com=com.slice(0,i)});
  const e=com.find(c=>ids.has(c.id))||com[com.length-1];return e?e.nom:'';
}
function exportar(ids,tit){
  const ex=!!(M.grid||M.cuad),tod=todos().every(o=>ids.has(o.x.id)),n=todos().filter(o=>ids.has(o.x.id)).length;
  if(!n){toast('Esa carpeta no tiene dibujos',2500);return}
  ventana('<h2>Exportar «'+esc((tit||TKP.act().nom).replace(/[«»]/g,''))+'»</h2><p>'+mas(n,'dibujo')+'. KML y KMZ conservan las carpetas; KMZ también lleva las fotos.</p><label>Formato <select id="cfm"><option value="kmz">KMZ (Google Earth)</option><option value="kml">KML</option><option value="gpkg">GeoPackage (QGIS)</option><option value="json">GeoJSON</option><option value="gpx">GPX (solo puntos y tracks)</option></select></label>'
   +(ex?'<label><input type="checkbox" id="cgx"'+(tod?' checked':'')+'> Incluir la grilla y la cuadrícula</label>':'')
   +'<div class="x"><button type="button" class="cbt" data-v="x">Cancelar</button>'+(navigator.share?'<button type="button" class="cbt" data-v="c">Compartir</button>':'')+'<button type="button" class="cbt m" data-v="d">Descargar</button></div>',v=>{
    const fm=$('#cfm').value,g=!!($('#cgx')&&$('#cgx').checked);D.close();
    ACC=v==='c'?'compartir':'bajar';XS=parte(M,ids,g);XT=(tit||'').replace(/[«»]/g,'');
    Promise.resolve(EXP[fm]()).catch(e=>alert(e&&e.message||'No se pudo exportar.')).then(()=>{XS=null;XT='';ACC='bajar'});
  });
}
API.exportarElegir=()=>{$('#sheet').hidden=true;abrir(true);sel=new Set();todos().forEach(o=>sel.add(o.x.id));M.carp.forEach(c=>sel.add(c.id));render()};

/* ---------- acciones ---------- */
function renombrar(k,x){
  const n=prompt('Nombre',nombre(k,x));if(n===null)return;const t=n.trim().slice(0,60);
  if(k==='marks')x.txt=t;else if(k==='tracks')x.nom=t||x.nom;else if(t)x.nom=t;else delete x.nom;
  cambio();
}
function ir(o){
  let c=o.x.cp?carpeta(M,o.x.cp):null,q=0;if(ui.oc[o.x.id]||API.oculto(o.x)){delete ui.oc[o.x.id];if(!o.x.cp)delete ui.oc['-'];while(c&&q++<60){delete ui.oc[c.id];c=carpeta(M,c.pa)}guardarUI();pintar()}
  abrir(false);if(window.TKB)TKB.seguir&&TKB.estado().seg&&TKB.seguir(false);
  if(o.k==='marks')map.setView([o.x.lat,o.x.lng],Math.max(map.getZoom(),17));
  else map.fitBounds(L.latLngBounds(o.x.pts.map(p=>[p[0],p[1]])),{padding:[50,50],maxZoom:18});
}
function menuItem(o){
  ventana('<h2>'+esc(nombre(o.k,o.x))+'</h2><p>'+esc(detalle(o.k,o.x))+'</p>'+op('ir','ver','Ver en el mapa')+op('ed','ed',o.k==='marks'?'Editar':'Cambiar nombre')+op('mv','mov','Mover a otra carpeta')+op('cp','cop','Copiar a otro mapa')+op('ex','exp','Exportar')+op('de','del','Eliminar','d')+PIE,v=>{
    D.close();const s=new Set([o.x.id]);
    if(v==='ir')ir(o);else if(v==='ed'){if(o.k==='marks')editarPunto(o.x);else renombrar(o.k,o.x)}else if(v==='mv')mover(s);else if(v==='cp')copiar(s);else if(v==='ex')exportar(s,'«'+nombre(o.k,o.x)+'»');else if(v==='de')eliminar(s);
  });
}
function menuCarpeta(id){
  const fijo=id==='-',c=fijo?null:carpeta(M,id),nom=fijo?SIN:c.nom,aq=(dest(M)||'-')===id;
  ventana('<h2>'+esc(nom)+'</h2>'+(aq?'<p>Aquí se guarda lo nuevo.</p>':op('aq','aqu','Guardar aquí lo nuevo'))+(fijo?'':op('sb','mas','Nueva carpeta adentro')+op('rn','ed','Cambiar nombre')+op('mv','mov','Mover a otra carpeta'))+op('vr','ver','Ver en el mapa')+op('cp','cop','Copiar a otro mapa')+op('ex','exp','Exportar carpeta')+(fijo?'':op('de','del','Eliminar carpeta','d'))+PIE,v=>{
    D.close();const s=idsDe(id);
    if(v==='aq'){ui.dest=fijo?'':id;guardarUI();panel();render()}
    else if(v==='sb')crear(id);
    else if(v==='rn'){const n=(prompt('Nombre de la carpeta',nom)||'').trim().slice(0,60);if(n){c.nom=n;cambio()}}
    else if(v==='mv')mover(s);else if(v==='cp')copiar(s);else if(v==='ex')exportar(s,'«'+nom+'»');
    else if(v==='vr'){
      const a=[];CL.forEach(k=>M[k].forEach(x=>{if(s.has(x.id))k==='marks'?a.push([x.lat,x.lng]):x.pts.forEach(p=>a.push([p[0],p[1]]))}));
      if(!a.length){toast('Esa carpeta no tiene dibujos',2500);return}
      delete ui.oc[id];guardarUI();pintar();abrir(false);map.fitBounds(L.latLngBounds(a),{padding:[50,50],maxZoom:18});
    }
    else if(v==='de')quitarCarpeta(c,s);
  });
}
function quitarCarpeta(c,s){
  const n=todos().filter(o=>s.has(o.x.id)).length,cs=M.carp.filter(x=>s.has(x.id)).length-1;
  if(!n&&!cs){borrar(s);return}
  ventana('<h2>Eliminar «'+esc(c.nom)+'»</h2><p>Contiene '+[cs?mas(cs,'carpeta'):'',n?mas(n,'dibujo'):''].filter(Boolean).join(' y ')+'.</p>'+op('so','mov','Quitar solo la carpeta y conservar lo de adentro')+op('to','del','Eliminar la carpeta y todo su contenido','d')+PIE,v=>{
    D.close();
    if(v==='to'){if(confirm('Se eliminará todo lo que hay en «'+c.nom+'». Puede recuperarlo con «Deshacer» mientras no cierre el mapa.\n\n¿Continuar?'))borrar(s);return}
    M.carp.forEach(x=>{if(x.pa===c.id)x.pa=c.pa});CL.forEach(k=>M[k].forEach(x=>{if(x.cp===c.id)x.cp=c.pa||''}));M.carp=M.carp.filter(x=>x!==c);cambio();
  });
}
P.onclick=e=>{
  const b=e.target.closest('button[data-x]');if(!b)return;const x=b.dataset.x,r=b.closest('.cf'),fo=r&&r.dataset.f,id=r&&(fo||r.dataset.i),o=r&&!fo?buscar(id):null;
  if(x==='cerrar')abrir(false);else if(x==='nueva'){const c=crear('');if(c)toast('Carpeta creada',1800)}
  else if(x==='dest')API.elegirDestino();
  else if(x==='ab'){if(ui.ab[id])delete ui.ab[id];else ui.ab[id]=1;guardarUI();render()}
  else if(x==='ojo'){if(ui.oc[id])delete ui.oc[id];else ui.oc[id]=1;guardarUI();pintar()}
  else if(x==='ir'&&o){if(sel){sel.has(id)?sel.delete(id):sel.add(id);render()}else ir(o)}
  else if(x==='mi'&&o)menuItem(o);else if(x==='mf')menuCarpeta(id);
  else if(x==='scan'){sel=null;render()}
  else if(x==='exp')API.exportarElegir();
  else if(x==='sexp')exportar(sel,tituloDe(sel));
  else if(x==='dsi')TKDRIVE.sinc(true);else if(x==='dsa')TKDRIVE.salir();
  else if(x==='cgu')guardarCopia(b);else if(x==='cab')$('#ccop').click();
};
TR.addEventListener('change',e=>{
  const s=e.target.dataset.s;if(!s||!sel)return;const l=s.startsWith('f:')?idsDe(s.slice(2)):new Set([s]);
  l.forEach(i=>{e.target.checked?sel.add(i):sel.delete(i)});
  if(!e.target.checked){let r=buscar(s),c=r?r.x.cp:s.startsWith('f:')&&s!=='f:-'?carpeta(M,s.slice(2)).pa:'';while(c){sel.delete(c);c=carpeta(M,c).pa}}
  render();
});

/* ---------- copia de seguridad del Mapa General (Drive, OneDrive, Dropbox…) ---------- */
async function guardarCopia(b){
  b.disabled=true;toast('Preparando la copia…',0);
  try{
    const bl=await TKP.exportar(TKP.act().id,true),d=new Date(),nom='Mapa General '+d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+' '+p2(d.getHours())+'h'+p2(d.getMinutes());
    let ok=false;
    if(navigator.share&&navigator.canShare)for(const[n,t]of[[nom+'.tkabi','application/json'],[nom+'.tkabi.txt','text/plain']]){
      const F=new File([bl],n,{type:t});let p=false;try{p=navigator.canShare({files:[F]})}catch(e){}
      if(!p)continue;
      try{await navigator.share({files:[F],title:nom});ok=true;break}catch(e){if(e&&e.name==='AbortError'){ok=true;break}}
    }
    if(!ok){const a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=nom+'.tkabi';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Copia descargada: '+nom+'.tkabi. Puede subirla a Drive, OneDrive o Dropbox.',6000)}
    else $('#hint').hidden=true;
  }catch(e){alert('No se pudo preparar la copia.')}
  b.disabled=false;
}
$('#ccop').onchange=async e=>{
  const fl=e.target.files[0];e.target.value='';if(!fl)return;
  try{
    const o=JSON.parse(await fl.text());if(!o||o.tkabi!==1||!o.datos||typeof o.datos['mapa-incendio']!=='string')throw 0;
    let m=JSON.parse(o.datos['mapa-incendio']);if(Array.isArray(m))m={areas:m};norm(m);const n=CL.reduce((s,k)=>s+m[k].length,0),fs=o.fotos||{};
    if(!confirm('«'+(o.nom||fl.name)+'» tiene '+mas(m.carp.length,'carpeta')+' y '+mas(n,'dibujo')+'.\n\nSe agregarán a su Mapa General sin borrar lo que ya tiene. ¿Continuar?'))return;
    if(REC||TKW){alert('Finalice el track antes de abrir una copia.');return}
    m.tracks=m.tracks.filter(t=>!t.rec);
    if(o.nom==='Mapa General'){
      /* copia de este mismo mapa: se unen; lo borrado después de hacer la copia vuelve, porque se está recuperando */
      delete m.del;const d=M.del;M.del={};const u=unir(M,m);u.capa=M.capa;Object.assign(M,u);M.del=d||{};
      for(const i of Object.keys(fs))await fput(i,await(await fetch(fs[i])).blob());
    }else{
      const pr=pegar(M,m,o.nom||'Copia');for(const[a,b]of pr)if(fs[a])await fput(b,await(await fetch(fs[a])).blob());
    }
    cambio();$('#bv').click();toast('Copia agregada al Mapa General',3500);
  }catch(x){alert('Ese archivo no es una copia de Tkabi.')}
};

/* ---------- carpeta de destino mientras se dibuja ---------- */
API.chip=()=>'<button type="button" class="cdd" data-dest="1" aria-label="Se guarda en '+esc(API.destino())+'. Cambiar carpeta"><svg viewBox="0 0 24 24" aria-hidden="true">'+I.carp+'</svg><span>'+esc(API.destino())+'</span></button>';
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-dest]')){e.stopPropagation();API.elegirDestino()}},true);
API.boton=x=>{const b=document.createElement('button');b.type='button';b.textContent='Carpeta: '+(x.cp?carpeta(M,x.cp).nom:SIN);b.style.cssText='display:block;margin-top:6px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:36px;padding:0 12px;font:600 14px system-ui;border-radius:8px;border:2px solid #1f4d3a;background:#fff;color:#1f4d3a;cursor:pointer';b.onclick=()=>{map.closePopup();mover(new Set([x.id]))};return b};
};
})();
