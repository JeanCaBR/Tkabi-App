/* Tkabi · «Pasar mis datos»: lleva lo guardado en el navegador de la dirección anterior a la nueva.
   Lo que se guarda sin nube pertenece a cada dirección, así que una no puede leer lo de la otra: las dos páginas, abiertas
   en el mismo navegador, se lo pasan directo entre pestañas (postMessage, solo entre estas dos direcciones). No pasa por ningún servidor.
   Reglas: nunca se borra nada en la dirección anterior; en la nueva nunca se reemplaza algo que cambió ahí (se agrega como copia);
   repetir el traslado no duplica. */
(function(){
'use strict';
const VIEJA='https://jeancabr.github.io',NUEVA='https://tkabi-app.com',RUTA='/Tkabi-App/pasar/',ETQ='tkabi-pasar-1';
const SC=/^(primer-reporte|segundo-reporte|mapa-incendio|sci-cab|sci\d{3}|informe)$/,REG='tkabi-proyectos',VF='tkabi-visor-fotos',ALM=['fotos','capas'];
const PREF=/^tkabi-(tema|crs|tam|mad-u|papel|ac|lc|visor-cuad|fx|inf|gen-mig|gen-fb:.+|wms3:.+)$/,VIS=/^tkabi-visor(-(notas|mio|cache):.+)?$/,PORP=/^tkabi-(carp|dcomp|telr|telr-n|drive):(.+)$/;
const LS=localStorage,$=s=>document.querySelector(s),V=$('#v');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),n1=(n,s,p)=>n+' '+(n===1?s:p||s+'s');
const J=(s,d)=>{try{const v=JSON.parse(s);return v==null?d:v}catch(e){return d}};
const h32=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return s.length.toString(36)+'.'+(h>>>0).toString(36)};
const fallo=m=>Object.assign(new Error(m),{claro:1});

/* ---------- base de datos del navegador ---------- */
const dbOf=p=>p.legacy?'tkabi-mapa':'tkabi-mapa-'+p.id;
const abrir=n=>new Promise((ok,no)=>{const r=indexedDB.open(n,2);r.onupgradeneeded=()=>ALM.forEach(s=>{if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s)});r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error)});
const pedirA=(d,s,f,modo)=>new Promise((ok,no)=>{const t=d.transaction(s,modo||'readonly'),q=f(t.objectStore(s));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error||new Error('bd'))});
async function conDB(n,f){const d=await abrir(n);try{return await f(d)}finally{d.close()}}
const llaves=n=>conDB(n,async d=>({fotos:await pedirA(d,'fotos',s=>s.getAllKeys()),capas:await pedirA(d,'capas',s=>s.getAllKeys())}));
const quitarDB=n=>new Promise(ok=>{const r=indexedDB.deleteDatabase(n);r.onsuccess=r.onerror=r.onblocked=()=>ok()});

/* ---------- qué hay guardado ---------- */
function vacio(o){if(o==null||o==='')return true;if(Array.isArray(o))return o.every(vacio);if(typeof o==='object')return Object.keys(o).every(k=>k==='capa'||vacio(o[k]));return false}
const pre=p=>p.legacy?'':'p:'+p.id+':';
function valores(p){const o={},a=pre(p);for(let i=0;i<LS.length;i++){const k=LS.key(i);if(k.startsWith(a)&&SC.test(k.slice(a.length)))o[k.slice(a.length)]=LS.getItem(k)}return o}
const sinNada=o=>Object.keys(o).every(k=>vacio(J(o[k],o[k])));
const firma=o=>h32(Object.keys(o).sort().map(k=>k+'='+o[k]).join('\n'));
const registro=()=>{const r=J(LS.getItem(REG),null);return r&&Array.isArray(r.list)?r:{v:1,act:'',list:[]}};
const grabando=s=>!!s&&s.includes('"rec":true');
/* nombre del mapa donde hay un track sin finalizar */
function trackAbierto(){
  for(const p of registro().list)if(grabando(valores(p)['mapa-incendio']))return p.gen?'Mapa General':p.nom;
  for(let i=0;i<LS.length;i++){const k=LS.key(i);if(k.startsWith('tkabi-visor-mio:')&&grabando(LS.getItem(k)))return 'un mapa compartido'}
  return '';
}
async function inventario(){
  const r=registro(),inv={v:1,reg:{act:r.act,gen:r.gen,prev:r.prev},pro:[],ls:{},vf:[]};
  for(const p of r.list){
    const d=valores(p),k=await llaves(dbOf(p)),f=J(LS.getItem('tkabi-fpend:'+p.id),[]);
    k.fotos=k.fotos.filter(x=>!f.includes(x)); /* fotos que la persona ya quitó */
    if(!p.ws&&!p.gen&&/^Proyecto \d+$/.test(p.nom)&&sinNada(d)&&!k.fotos.length&&!k.capas.length)continue;
    if(p.gen&&sinNada(d)&&!k.capas.length)continue;
    inv.pro.push({p,d,fotos:k.fotos,capas:k.capas});
  }
  for(let i=0;i<LS.length;i++){const k=LS.key(i);if(PREF.test(k)||VIS.test(k)||PORP.test(k))inv.ls[k]=LS.getItem(k)}
  inv.vf=(await llaves(VF)).fotos;
  return inv;
}
const leer=(db,s,k)=>conDB(db,d=>pedirA(d,s,t=>t.get(k)));
function resumen(inv){
  const o=[];
  inv.pro.forEach(x=>{
    if(x.p.ws){o.push(['Formulario asignado: '+(x.p.nom||''),'']);return}
    const t=[],m=J(x.d['mapa-incendio'],{}),dib=Array.isArray(m)?m.length:['areas','lines','tracks','marks'].reduce((s,k)=>s+((m[k]||[]).length),0),fo=Object.keys(x.d).filter(k=>k!=='mapa-incendio'&&k!=='sci-cab'&&!vacio(J(x.d[k],''))).length;
    if(dib)t.push(n1(dib,'dibujo'));if(fo)t.push(n1(fo,'formulario'));if(x.fotos.length)t.push(n1(x.fotos.length,'foto'));if(x.capas.length)t.push(n1(x.capas.length,'capa')+' de referencia');
    o.push([x.p.gen?'Mapa General':x.p.nom,t.join(', ')||'Sin contenido']);
  });
  const v=J(inv.ls['tkabi-visor'],[]),no=Object.keys(inv.ls).filter(k=>k.startsWith('tkabi-visor-notas:')).reduce((s,k)=>s+J(inv.ls[k],[]).length,0);
  if(v.length||no||inv.vf.length)o.push(['Mapas que otras personas le compartieron',[v.length?n1(v.length,'mapa'):'',no?n1(no,'nota suya','notas suyas'):'',inv.vf.length?n1(inv.vf.length,'foto'):''].filter(Boolean).join(', ')]);
  return o;
}
const listaHTML=l=>'<ul class="l">'+l.map(x=>'<li><b>'+esc(x[0])+'</b>'+(x[1]?'<small>'+esc(x[1])+'</small>':'')+'</li>').join('')+'</ul>';

/* ---------- guardar en la dirección nueva ---------- */
/* F = {inv, dar(db,almacén,llave)}; av(hechas,total,texto) */
async function recibir(F,av){
  const inv=F.inv;if(!inv||inv.v!==1||!Array.isArray(inv.pro))throw fallo('Los datos recibidos no son de Tkabi.');
  const g=trackAbierto();if(g)throw fallo('En esta dirección hay un track sin finalizar en «'+g+'». Finalícelo y vuelva a intentarlo.');
  const R=registro(),huecos=[],habia=new Set(),res={nuevos:[],act:[],copia:[],igual:[],queda:[],fotos:0},ids={};
  const nuevoId=()=>{let i;do{i='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}while(R.list.some(p=>p.id===i));return i};
  const libre=b=>{let n=b,i=2;while(R.list.some(p=>p.nom===n&&(habia.size||!huecos.includes(p))))n=b+' ('+(i++)+')';return n};
  const fijar=()=>{try{LS.setItem(REG,JSON.stringify(R))}catch(e){throw fallo('No hay espacio en este navegador para guardar más datos.')}};
  const total=inv.pro.reduce((s,x)=>s+x.fotos.length+x.capas.length,0)+(inv.vf||[]).length;let n=0;
  /* vacíos que Tkabi crea solo: se quitan si llegan proyectos de verdad */
  for(const p of R.list){if(p.ws||p.gen)continue;const k=await llaves(dbOf(p));if(/^Proyecto \d+$/.test(p.nom)&&sinNada(valores(p))&&!k.fotos.length&&!k.capas.length)huecos.push(p);else habia.add(p.id)}

  /* copia lo que falte de un almacén, de uno en uno, y comprueba que quedó */
  async function traer(de,a,s,l){
    if(!l.length)return;
    await conDB(a,async d=>{
      const ya=new Set(await pedirA(d,s,t=>t.getAllKeys()));
      for(const k of l){
        av(n,total);n++;if(ya.has(k))continue;
        const v=await F.dar(de,s,k);if(v==null)continue;
        try{await pedirA(d,s,t=>t.put(v,k),'readwrite')}catch(e){throw fallo('No hay espacio en este dispositivo para guardar las fotos.')}
        const c=await pedirA(d,s,t=>t.get(k));if(!c||(v instanceof Blob&&c.size!==v.size))throw new Error('foto incompleta');
        if(s==='fotos')res.fotos++;
      }
    });
  }
  /* escribe los formularios; si algo falla, deja lo que había */
  function escribir(p,d){
    const antes=valores(p),a=pre(p);
    try{
      Object.keys(antes).forEach(k=>{if(!(k in d))LS.removeItem(a+k)});
      Object.keys(d).forEach(k=>{if(SC.test(k)&&typeof d[k]==='string'){LS.setItem(a+k,d[k]);if(LS.getItem(a+k)!==d[k])throw 0}});
    }catch(e){Object.keys(d).forEach(k=>LS.removeItem(a+k));Object.keys(antes).forEach(k=>{try{LS.setItem(a+k,antes[k])}catch(x){}});throw fallo('No hay espacio en este navegador para guardar más datos.')}
  }
  async function agregar(x,cambios,nom){
    const p=Object.assign({},x.p,cambios),de=dbOf(x.p);delete p.legacy;delete p.pas;
    if(x.p.legacy||!/^p[a-z0-9]{2,30}$/.test(p.id)||R.list.some(y=>y.id===p.id))p.id=nuevoId();
    p.nom=p.gen?'Mapa General':libre(String(nom||p.nom||'Proyecto').slice(0,90));
    try{await traer(de,dbOf(p),'fotos',x.fotos);await traer(de,dbOf(p),'capas',x.capas);escribir(p,x.d)}
    catch(e){await quitarDB(dbOf(p));throw e}
    p.pas={o:x.p.id,h:x.h,v:firma(valores(p))};R.list.push(p);fijar();return p;
  }
  for(const x of inv.pro){
    const p=x.p;x.h=h32(firma(x.d)+'|'+x.fotos.slice().sort().join()+'|'+x.capas.slice().sort().join());
    const pas=R.list.filter(y=>y.pas&&y.pas.o===p.id&&!!y.ws===!!p.ws&&!!y.gen===!!p.gen).pop();
    if(p.gen){
      /* Mapa General: se unen los dibujos; de cada uno queda el cambio más reciente */
      const q=R.list.find(y=>y.gen&&(y.du||'')===(p.du||''))||R.list.find(y=>y.gen&&(!y.du||!p.du));
      if(!q){const c=await agregar(x,{});ids[p.id]=c.id;if(!R.gen||inv.reg.gen===p.id)R.gen=c.id;fijar();res.nuevos.push('Mapa General');continue}
      ids[p.id]=q.id;
      if(q.pas&&q.pas.h===x.h){n+=x.fotos.length+x.capas.length;res.igual.push('Mapa General');continue}
      const d=valores(q),A=J(d['mapa-incendio'],{}),B=J(x.d['mapa-incendio'],{}),arr=m=>Array.isArray(m)?{areas:m}:m,U=TKCAR.unir(arr(A),arr(B)),s=JSON.stringify(U);
      const us=x.fotos.filter(f=>s.includes(JSON.stringify(f)));n+=x.fotos.length-us.length;
      await traer(dbOf(p),dbOf(q),'fotos',us);await traer(dbOf(p),dbOf(q),'capas',x.capas);
      escribir(q,Object.assign({},x.d,d,{'mapa-incendio':s}));
      if(!q.du&&p.du)q.du=p.du;if(!R.gen)R.gen=q.id;q.mod=Date.now();q.pas={o:p.id,h:x.h};fijar();res.act.push('Mapa General');continue;
    }
    let q=pas||(!p.legacy&&R.list.find(y=>y.id===p.id&&!y.legacy&&!!y.ws===!!p.ws))||(p.ws?R.list.find(y=>y.ws&&y.ws.aid===p.ws.aid):p.nube&&R.list.find(y=>y.nube&&y.nube.id===p.nube.id))||null;
    if(!q){const c=await agregar(x,{});ids[p.id]=c.id;res.nuevos.push(c.nom);continue}
    const aqui=firma(valores(q)),alla=firma(x.d);
    if(q.pas&&q.pas.h===x.h){ids[p.id]=q.id;n+=x.fotos.length+x.capas.length;res.igual.push(q.nom);continue}
    const atras=q.nube&&p.nube&&q.nube.rev>p.nube.rev,sinCambios=p.nube&&q.nube&&p.nube.id===q.nube.id&&p.mod<=p.nube.lm;
    if(aqui===alla||(sinCambios&&!q.pas)){
      /* el mismo proyecto ya está aquí (por ejemplo, traído de la nube): solo faltan sus fotos, que no van a la nube */
      ids[p.id]=q.id;await traer(dbOf(p),dbOf(q),'fotos',x.fotos);await traer(dbOf(p),dbOf(q),'capas',x.capas);
      q.pas={o:p.id,h:x.h,v:aqui};fijar();res.act.push(q.nom);
    }else if(q.pas&&q.pas.v===aqui&&!atras){
      /* aquí no se ha tocado desde el traslado anterior: se pone al día */
      ids[p.id]=q.id;await traer(dbOf(p),dbOf(q),'fotos',x.fotos);await traer(dbOf(p),dbOf(q),'capas',x.capas);
      escribir(q,x.d);['nube','comp','lk','ws'].forEach(k=>{if(p[k])q[k]=p[k];else delete q[k]});q.mod=p.mod;
      q.pas={o:p.id,h:x.h,v:firma(valores(q))};fijar();res.act.push(q.nom);
    }else if(p.ws){ids[p.id]=q.id;n+=x.fotos.length+x.capas.length;res.queda.push(q.nom)}
    else{
      /* cambió en los dos lados: se conservan ambos */
      const c=await agregar(x,{nube:undefined,comp:undefined,lk:undefined},p.nom+' (dirección anterior)');res.copia.push(c.nom);
    }
  }

  /* mapas compartidos que se han abierto, con las notas, áreas y recorridos propios */
  await traer(VF,VF,'fotos',inv.vf||[]);
  const por=(a,b,k)=>{const m=new Map();a.concat(b).forEach(x=>{if(x&&!m.has(x[k]))m.set(x[k],x)});return[...m.values()]};
  const pon=(k,v,leve)=>{try{LS.setItem(k,v)}catch(e){if(!leve)throw fallo('No hay espacio en este navegador para guardar más datos.')}};
  const L=inv.ls||{},orden=Object.keys(L).sort((a,b)=>/-cache:/.test(a)-/-cache:/.test(b));
  for(const k of orden){
    const s=L[k],y=LS.getItem(k);if(typeof s!=='string')continue;let m;
    if(k==='tkabi-visor')pon(k,JSON.stringify(por(J(y,[]),J(s,[]),'p').sort((a,b)=>(b.t||0)-(a.t||0)).slice(0,20)));
    else if(k.startsWith('tkabi-visor-notas:'))pon(k,JSON.stringify(por(J(y,[]),J(s,[]),'id')));
    else if(k.startsWith('tkabi-visor-mio:')){const a=J(y,{}),b=J(s,{});pon(k,JSON.stringify(Object.assign({},b,a,{areas:por(a.areas||[],b.areas||[],'id'),tracks:por(a.tracks||[],b.tracks||[],'id')})))}
    else if(k.startsWith('tkabi-visor-cache:')){if(y==null||(J(s,{}).t||0)>(J(y,{}).t||0))pon(k,s,true)}
    else if((m=PORP.exec(k))){
      const i=ids[m[2]],c=i&&'tkabi-'+m[1]+':'+i;if(!c||LS.getItem(c)!=null)continue;
      /* Google Drive: queda conectado, pero se vuelve a comparar todo desde cero */
      if(m[1]==='drive'){if(J(s,{}).on)pon(c,'{"on":1}')}else pon(c,s);
    }
    else if(PREF.test(k)&&y==null)pon(k,s,true);
  }
  if(!habia.size){
    const a=ids[inv.reg.act]||ids[inv.reg.prev],b=R.list.find(p=>p.id===a&&!p.ws&&!p.gen)||R.list.find(p=>!p.ws&&!p.gen&&!huecos.includes(p));
    if(b){R.act=b.id;huecos.forEach(p=>R.list.splice(R.list.indexOf(p),1));delete R.prev}
  }
  if(!R.list.some(p=>!p.ws&&!p.gen)){const i=nuevoId(),t=Date.now();R.list.push({id:i,nom:'Proyecto 1',t,mod:t});R.act=i}
  fijar();av(total,total);
  /* comprobación final con lo que de verdad quedó guardado */
  const Z=registro();for(const i of Object.values(ids))if(!Z.list.some(p=>p.id===i))throw fallo('Otra pestaña de Tkabi cambió la lista de proyectos. Ciérrela y vuelva a intentarlo.');
  return res;
}

/* ---------- copia en un archivo ---------- */
const MAG='TKABI-DATOS-1\n';
async function aArchivo(inv,av){
  const b=[],ix=[];let off=0;
  const meter=x=>{b.push(x);const z=x.size==null?x.byteLength:x.size;ix.push([off,z]);off+=z;return ix.length-1};
  const plano=v=>{
    if(v instanceof Blob)return{$b:meter(v),t:v.type};
    if(v instanceof ArrayBuffer)return{$b:meter(v),a:'ArrayBuffer'};
    if(ArrayBuffer.isView(v))return{$b:meter(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength)),a:v.constructor.name};
    if(Array.isArray(v))return v.map(plano);
    if(v&&typeof v==='object'){const o={};Object.keys(v).forEach(k=>{o[k]=plano(v[k])});return o}
    return v;
  };
  const it={},l=inv.pro.flatMap(x=>ALM.flatMap(s=>x[s].map(k=>[dbOf(x.p),s,k]))).concat(inv.vf.map(k=>[VF,'fotos',k]));let n=0;
  for(const[d,s,k]of l){av(n++,l.length);it[JSON.stringify([d,s,k])]=plano(await leer(d,s,k))}
  const cab=new TextEncoder().encode(JSON.stringify({inv,it,ix}));
  return new Blob([MAG,String(cab.length).padStart(12,'0'),cab].concat(b),{type:'application/octet-stream'});
}
async function deArchivo(f){
  const M=MAG.length,c=await f.slice(0,M+12).text(),z=+c.slice(M);
  if(!c.startsWith(MAG)||!(z>0)||M+12+z>f.size)throw fallo('Ese archivo no es una copia de «Pasar mis datos».');
  const o=J(await f.slice(M+12,M+12+z).text(),null),base=M+12+z;if(!o||!o.inv)throw fallo('El archivo está dañado.');
  const fin=(o.ix||[]).reduce((m,x)=>Math.max(m,x[0]+x[1]),0);if(base+fin>f.size)throw fallo('El archivo está incompleto. Guárdelo de nuevo desde la dirección anterior.');
  const TA={Uint8Array,Uint8ClampedArray,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array};
  const vivo=async v=>{
    if(Array.isArray(v)){const r=[];for(const x of v)r.push(x&&typeof x==='object'?await vivo(x):x);return r}
    if(v&&typeof v==='object'){
      if(typeof v.$b==='number'){const[a,l]=o.ix[v.$b],u=await f.slice(base+a,base+a+l).arrayBuffer();return v.a?(TA[v.a]?new TA[v.a](u):u):new Blob([u],{type:v.t||''})}
      const r={};for(const k of Object.keys(v))r[k]=await vivo(v[k]);return r;
    }
    return v;
  };
  return{inv:o.inv,dar:async(d,s,k)=>{const q=JSON.stringify([d,s,k]);return q in o.it?vivo(o.it[q]):null}};
}

/* ---------- pantallas ---------- */
const barra=t=>{V.innerHTML='<h1>'+esc(t)+'</h1><progress id="pb" max="1" aria-label="Avance"></progress><p id="pt" class="m">No cierre ninguna de las dos pestañas.</p>'};
const avance=(a,b)=>{const p=$('#pb');if(!p)return;if(b){p.max=b;p.value=a;$('#pt').textContent='Fotos y capas: '+a+' de '+b+'. No cierre ninguna de las dos pestañas.'}};
const texto=e=>e&&e.claro?e.message:'Algo falló y el traslado no terminó.';
const NOPASA='<h2>Qué no pasa</h2><ul><li>Su sesión. En la dirección nueva entre otra vez con el mismo correo; los proyectos de la nube son los mismos.</li><li>Los mapas descargados para usar sin internet. Descárguelos de nuevo.</li></ul>';

function pantallaFin(r){
  const l=[];const ag=(t,a)=>{if(a.length)l.push([t,a.join(', ')])};
  ag('Agregado',r.nuevos);ag('Puesto al día',r.act);ag('Agregado como copia, porque cambió en las dos direcciones',r.copia);ag('Ya estaba',r.igual);ag('No se reemplazó, porque aquí también cambió',r.queda);if(r.fotos)l.push(['Fotos copiadas',String(r.fotos)]);
  V.innerHTML='<h1>Listo, sus datos ya están aquí</h1>'+(l.length?listaHTML(l):'<p>Pasaron sus ajustes y los mapas que le compartieron.</p>')+'<p>Ábralos y compruebe que está todo. Lo que tenía en la dirección anterior sigue ahí, sin cambios.</p><a class="b" href="../">Abrir Tkabi</a><p class="m">Desde ahora trabaje solo en esta dirección: lo que cambie en la anterior no aparece aquí, salvo lo que guarde en la nube.</p>';
}
function pantallaMal(e,otra){V.innerHTML='<h1>No se pudo completar</h1><p class="e">'+esc(texto(e))+'</p><p>No se borró nada. Puede intentarlo otra vez: lo que ya pasó no se duplica.</p>';const b=document.createElement('button');b.className='b';b.textContent='Intentar de nuevo';b.onclick=otra;V.append(b)}

/* dirección nueva */
async function desdeArchivo(f){
  barra('Abriendo el archivo…');$('#pt').textContent='No cierre esta página.';
  try{const F=await deArchivo(f);pantallaFin(await recibir(F,avance))}catch(e){pantallaMal(e,inicioNueva)}
}
function inicioNueva(){
  V.innerHTML='<h1>Traer mis datos a esta dirección</h1><p>Lo que guardó sin nube en <b>jeancabr.github.io/Tkabi-App</b> está en este mismo navegador, pero en la otra dirección. Aquí lo puede traer.</p><p>Hágalo en el mismo navegador y dispositivo donde usaba Tkabi, y cierre antes las otras pestañas de Tkabi.</p><a class="b" href="'+VIEJA+RUTA+'">Ir a la dirección anterior</a><button type="button" class="b s" id="ab">Abrir una copia en archivo</button><input type="file" id="fi" hidden>'+NOPASA;
  $('#ab').onclick=()=>$('#fi').click();$('#fi').onchange=e=>{const f=e.target.files[0];if(f)desdeArchivo(f)};
}
function conexion(){
  const o=window.opener;if(!o){inicioNueva();return}
  barra('Recibiendo sus datos…');
  let F=null,id=0;const esp=new Map(),env=(m)=>o.postMessage(Object.assign({q:ETQ},m),VIEJA);
  const t0=Date.now(),t=setInterval(()=>{if(F)return clearInterval(t);if(Date.now()-t0>20000){clearInterval(t);removeEventListener('message',oir);pantallaMal(fallo('No hubo respuesta de la dirección anterior.'),inicioNueva);return}env({e:'listo'})},400);
  async function oir(ev){
    if(ev.origin!==VIEJA||ev.source!==o||!ev.data||ev.data.q!==ETQ)return;const m=ev.data;
    if(m.e==='da'){const p=esp.get(m.id);if(p){esp.delete(m.id);clearTimeout(p.t);m.mal?p.no(new Error('lectura')):p.ok(m.v)}return}
    if(m.e!=='inventario'||F)return;
    F={inv:m.inv,dar:(d,s,k)=>new Promise((ok,no)=>{const i=++id;esp.set(i,{ok,no,t:setTimeout(()=>{esp.delete(i);no(fallo('La pestaña de la dirección anterior dejó de responder.'))},60000)});env({e:'pide',id:i,d,s,k})})};
    try{const r=await recibir(F,(a,b)=>{avance(a,b);env({e:'va',a,b})});env({e:'fin'});pantallaFin(r)}
    catch(e){env({e:'mal',m:texto(e)});pantallaMal(e,()=>{location.href=VIEJA+RUTA})}
    removeEventListener('message',oir);history.replaceState(null,'',location.pathname);
  }
  addEventListener('message',oir);env({e:'listo'});
}

/* dirección anterior */
async function inicioVieja(){
  let inv;try{inv=await inventario()}catch(e){pantallaMal(fallo('No se pudo leer lo guardado en este navegador.'),inicioVieja);return}
  const l=resumen(inv);
  if(!l.length){V.innerHTML='<h1>Aquí no hay datos por pasar</h1><p>En este navegador no hay proyectos, fotos ni notas guardadas. Si usaba Tkabi en otro navegador o dispositivo, abra esta página ahí.</p><p>Si guardó sus proyectos en la nube, solo tiene que entrar con su correo en la dirección nueva.</p><a class="b" href="'+NUEVA+'/">Ir a la dirección nueva</a>';return}
  V.innerHTML='<h1>Pasar mis datos a <span style="white-space:nowrap">tkabi-app.com</span></h1><p>Se copia lo que está guardado en este navegador. Aquí no se borra nada y los datos no pasan por internet: van directo de una pestaña a la otra.</p><p>Antes de empezar, cierre las otras pestañas de Tkabi.</p>'+listaHTML(l)+'<button type="button" class="b" id="pa">Pasar mis datos</button><p class="e" id="er" role="alert" hidden></p>'+NOPASA+'<h2>Si no funciona</h2><p>Guarde una copia en un archivo y ábrala desde la misma página en la dirección nueva. El archivo incluye todos los formularios, también el registro de víctimas si lo llenó: no lo comparta y bórrelo al terminar.</p><button type="button" class="b s" id="ar">Guardar una copia en archivo</button>';
  const mal=t=>{const e=$('#er');e.textContent=t;e.hidden=false;e.scrollIntoView({block:'center'})};
  const frena=()=>{const g=trackAbierto();if(g)mal('Hay un track sin finalizar en «'+g+'». Finalícelo y vuelva a esta página.');return!!g};
  $('#pa').onclick=()=>{
    if(frena())return;
    const w=window.open(NUEVA+'/pasar/#recibir','_blank');
    if(!w){mal('El navegador bloqueó la pestaña nueva. Permita las ventanas emergentes de esta página o use la copia en archivo.');return}
    enviar(w);
  };
  $('#ar').onclick=async()=>{
    if(frena())return;const b=$('#ar');b.disabled=true;
    try{
      const x=await aArchivo(await inventario(),(a,c)=>{b.textContent='Preparando… '+a+' de '+c}),a=document.createElement('a');
      a.href=URL.createObjectURL(x);a.download='Tkabi-mis-datos.tkabidatos';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);b.textContent='Copia guardada. Guardar otra vez';
    }catch(e){mal('No se pudo preparar el archivo.');b.textContent='Guardar una copia en archivo'}
    b.disabled=false;
  };
}
function enviar(w){
  barra('Pasando sus datos…');$('#pt').textContent='Siga en la pestaña que se abrió. No cierre esta.';
  let inv=null,oyo=false;const env=m=>w.postMessage(Object.assign({q:ETQ},m),NUEVA);
  const fin=()=>{clearTimeout(t);clearInterval(c);removeEventListener('message',oir)};
  const t=setTimeout(()=>{if(!oyo){fin();pantallaMal(fallo('La dirección nueva no respondió. Revise su internet o use la copia en archivo.'),inicioVieja)}},25000);
  const c=setInterval(()=>{if(w.closed){fin();pantallaMal(fallo('Se cerró la pestaña de la dirección nueva antes de terminar.'),inicioVieja)}},1000);
  async function oir(ev){
    if(ev.origin!==NUEVA||ev.source!==w||!ev.data||ev.data.q!==ETQ)return;const m=ev.data;
    if(m.e==='listo'){if(oyo)return;oyo=true;try{inv=await inventario();env({e:'inventario',inv})}catch(e){fin();pantallaMal(fallo('No se pudo leer lo guardado en este navegador.'),inicioVieja)}}
    else if(m.e==='pide'){try{env({e:'da',id:m.id,v:await leer(String(m.d),m.s==='capas'?'capas':'fotos',m.k)})}catch(e){env({e:'da',id:m.id,mal:1})}}
    else if(m.e==='va'){const p=$('#pb');if(p&&m.b){p.max=m.b;p.value=m.a}}
    else if(m.e==='mal'){fin();pantallaMal(fallo(String(m.m||'')),inicioVieja)}
    else if(m.e==='fin'){fin();V.innerHTML='<h1>Sus datos ya están en tkabi-app.com</h1><p>Compruebe en la otra pestaña que está todo. Lo de aquí se conserva como estaba.</p><p>Desde ahora trabaje solo en la dirección nueva. Ya puede cerrar esta pestaña.</p>'}
  }
  addEventListener('message',oir);
}

if(window.TKNativo||(location.origin!==VIEJA&&location.origin!==NUEVA))V.innerHTML='<h1>Pasar mis datos</h1><p>Esta página es para la versión web, en jeancabr.github.io/Tkabi-App o en tkabi-app.com.</p>';
else if(location.origin===VIEJA)inicioVieja();
else if(location.hash==='#recibir')conexion();
else inicioNueva();
})();
