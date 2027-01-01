/* Tkabi · ubicación en campo. Quien abre un mapa compartido puede enviar su posición al responsable, y solo él la ve.
   Regla para no gastar la nube: el teléfono anota seguido, pero envía cada 2 minutos si se mueve y cada 5 si está quieto; el mapa del responsable revisa cada minuto;
   cada persona ocupa un solo documento (proyectos/{p}/ubic/{persona}) con su última posición y un recorrido resumido.
   En la app de Android lo hace el servicio nativo (UbicEnvio.java, con las mismas reglas); aquí está la versión web. */
(function(){
'use strict';
if(window.TKUBI)return;
const FS=window.TK_FS||'https://firestore.googleapis.com/v1/projects/tkabi-app/databases/(default)/documents',NOM='projects/tkabi-app/databases/(default)/documents/';
const LLAVE='AIzaSyARjyJLE8Zl7452GX_ODzRpF73aenmpuD4',MIN=60000,HORAS=12*3600000,DIA=24*3600000;
const T_MOV=window.TK_UBI_T||2*MIN,T_QUI=T_MOV*2.5,REP=Math.min(MIN,T_MOV);
const B=()=>window.TKFB,esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const lee=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v}catch(e){return d}},pon=(k,v)=>{try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const dist=(a,b)=>{const r=Math.PI/180,x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])/2*r),y=(b[0]-a[0])*r;return Math.sqrt(x*x+y*y)*6371008.8};
const hace=t=>{const m=Math.max(0,Math.round((Date.now()-t)/MIN));return m<1?'hace un momento':m<60?'hace '+m+' min':m<1440?'hace '+Math.floor(m/60)+' h'+(m%60&&m<600?' '+m%60+' min':''):'hace '+Math.floor(m/1440)+' d'};

/* ---------- Firestore por su dirección web: alcanza para esto y evita cargar más código ---------- */
const aV=v=>typeof v==='number'?{doubleValue:v}:typeof v==='boolean'?{booleanValue:v}:{stringValue:String(v)};
const deV=v=>'doubleValue'in v?v.doubleValue:'integerValue'in v?+v.integerValue:'booleanValue'in v?v.booleanValue:'timestampValue'in v?Date.parse(v.timestampValue):v.stringValue;
const deD=d=>{const o={id:d.name.split('/').pop()};Object.keys(d.fields||{}).forEach(k=>{o[k]=deV(d.fields[k])});return o};
const falla=(m,c)=>Object.assign(new Error(m),{code:c});
async function rest(m,u,b,otra){
  const t=await B().token(!!otra);let r;
  try{r=await fetch(FS+u,{method:m,headers:Object.assign({Authorization:'Bearer '+t},b?{'Content-Type':'application/json'}:{}),body:b?JSON.stringify(b):undefined})}catch(e){throw falla('Sin internet.','red')}
  if(r.ok)return r.status===204?{}:r.json();
  /* recién confirmado el correo, la sesión puede traer el permiso anterior: se renueva y se intenta una vez más */
  if(r.status===403&&!otra)return rest(m,u,b,true);
  if(r.status===403)throw falla('La nube no lo permitió.','no');if(r.status===404)throw falla('No existe.','nada');
  throw falla(r.status===429?'La nube llegó a su límite diario. Se reinicia en la madrugada.':'La nube no respondió ('+r.status+').',r.status===401?'sesion':'red');
}
const ruta=(p,u)=>'proyectos/'+p+'/ubic/'+u;
/* escribe con la hora del servidor en «t» (y en «ini» al empezar) */
const escribir=(p,u,o,ini,mask)=>rest('POST',':commit',{writes:[Object.assign({update:{name:NOM+ruta(p,u),fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateTransforms:['t'].concat(ini?['ini']:[]).map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'}))},mask?{updateMask:{fieldPaths:Object.keys(o)}}:{})]});
const quitar=r=>rest('DELETE','/proyectos/'+r).catch(e=>{if(e.code!=='nada')throw e});
/* junto con la ubicación se borra el contacto de emergencia que la persona aceptó mostrar */
const borrarDoc=async(p,u)=>{await quitar(p+'/contacto/'+u).catch(e=>{if(e.code!=='no')throw e});await quitar(p+'/ubic/'+u)};
async function listar(p,desde,col){
  const q={from:[{collectionId:col||'ubic'}],orderBy:[{field:{fieldPath:'t'}}],limit:200};
  if(desde)q.where={fieldFilter:{field:{fieldPath:'t'},op:'GREATER_THAN',value:{timestampValue:new Date(desde).toISOString()}}};
  return(await rest('POST','/proyectos/'+p+':runQuery',{structuredQuery:q})).filter(x=>x.document).map(x=>deD(x.document));
}
const borrarUbic=async p=>{for(const x of await listar(p))await borrarDoc(p,x.id);pon('tkabi-per:'+p,null)};
/* al borrar un proyecto o revocar su código también se borran las ubicaciones, los contactos y las emergencias recibidas */
const borrarTodas=async p=>{await borrarUbic(p);for(const c of['contacto','emerg'])for(const x of await listar(p,0,c).catch(e=>{if(e.code==='no')return[];throw e}))await quitar(p+'/'+c+'/'+x.id)};

/* ---------- recorrido resumido ---------- */
const TOPE=200;
function sumar(tr,q){ /* q=[lat,lng,segundos] */
  const u=tr[tr.length-1];if(u&&(q[2]-u[2]<30||(dist(u,q)<25&&q[2]-u[2]<600)))return;
  tr.push(q);if(tr.length>TOPE)for(let i=TOPE/2-1;i>0;i-=2)tr.splice(i,1); /* se aligera la mitad más vieja */
}
const cadena=tr=>tr.map(q=>q[0].toFixed(5)+','+q[1].toFixed(5)+','+Math.round(q[2])).join(';');
const trazo=s=>String(s||'').split(';').map(x=>x.split(',').map(Number)).filter(q=>q.length===3&&q.every(isFinite)&&Math.abs(q[0])<=90&&Math.abs(q[1])<=180);

/* ================= quien está en campo ================= */
const K='tkabi-ubic',KF='tkabi-ubic-fin',NAT=!!(window.TKNativo&&TKNativo.ubicIniciar);
let E=lee(K,null),reloj=0,vig=null,enviando=false,V=null,chip=null,dlg=null;
const activo=()=>!!E&&Date.now()<E.hasta;
const cargarSDK=()=>B()?B().listo:new Promise((ok,no)=>{const s=document.createElement('script');s.src=(window.TKN_SDK||'../nube-sdk.js');s.onload=()=>B()?B().listo.then(ok,ok):no(falla('No se pudo conectar.','red'));s.onerror=()=>no(falla('Sin internet.','red'));document.head.appendChild(s)});

async function empezar(v,perfil,con){
  const u=B().usuario();
  E={pid:v.pid,nomP:v.nom,uid:u.uid,nom:perfil.nom,org:perfil.org||'',ini:Date.now(),hasta:Date.now()+HORAS,tr:[],u:null,ult:0,creado:false};
  if(NAT){
    const r=await TKNativo.ubicIniciar({pid:E.pid,uid:E.uid,nom:E.nom,org:E.org,titulo:E.nomP,refresco:B().refresco(),llave:LLAVE,hasta:E.hasta});
    E.nat=1;if(r&&r.optimizada)E.bat=1;
  }
  abre=Date.now()+6000;setTimeout(pinta,6100);
  if(con)E.con=1;pon(K,E);correr();pinta();
  if(con)mostrarContacto(E,perfil);
}
/* solo si la persona lo marcó: el responsable ve su teléfono y su contacto de emergencia mientras comparte la ubicación */
function mostrarContacto(e,p,i){
  const o={nom:p.nom};['tel','ecn','ecr','ecc','ecm'].forEach(k=>{o[k]=p[k]||''});
  rest('POST',':commit',{writes:[{update:{name:NOM+'proyectos/'+e.pid+'/contacto/'+e.uid,fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateTransforms:[{fieldPath:'t',setToServerValue:'REQUEST_TIME'}]}]}).catch(x=>{if(x.code!=='no'&&(i||0)<40)setTimeout(()=>{if(E===e)mostrarContacto(e,p,(i||0)+1)},30000)});
}
function correr(){
  clearInterval(reloj);if(!E)return;
  reloj=setInterval(paso,NAT?5000:Math.min(15000,REP));
  if(!NAT&&!vig&&navigator.geolocation)vig=navigator.geolocation.watchPosition(p=>{
    const c=p.coords;if(!E||c.accuracy>100)return;const s=Math.round(p.timestamp/1000);E.u=[c.latitude,c.longitude,s,c.accuracy];sumar(E.tr,E.u.slice(0,3));pon(K,E);if(!E.ult)paso();
  },()=>{},{enableHighAccuracy:true,maximumAge:15000,timeout:60000});
  paso();
}
async function paso(ya){
  if(!E)return;
  if(Date.now()>E.hasta){parar('La ubicación dejó de compartirse: pasaron 12 horas.');return}
  if(NAT){
    const r=await TKNativo.ubicEstado().catch(()=>null);if(!r||!E)return;
    E.ult=r.ult||0;E.sin=!!r.sin;if(r.err){caer(r.err);return}
    if(!r.activo){parar('');return}pinta();return;
  }
  if(!E.u||enviando)return;
  const n=Date.now(),d=n-E.ult,m=!E.env||dist(E.env,E.u)>40;
  if(!(ya===true?d>=MIN||!E.ult:!E.ult||(m&&d>=T_MOV)||d>=T_QUI)||(E.no&&n<E.no))return;
  enviando=true;const e=E;
  try{
    const o={nom:e.nom,org:e.org,lat:e.u[0],lng:e.u[1],ac:Math.round(e.u[3]),tg:e.u[2]*1000,pts:cadena(e.tr),fin:false};
    await escribir(e.pid,e.uid,o,!e.creado,e.creado);
    e.creado=true;e.ult=Date.now();e.env=e.u.slice(0,2);e.sin=false;delete e.no;
  }catch(x){
    e.no=Date.now()+REP;e.sin=true;
    if(x.code==='no'){ /* ¿lo retiraron, o fue un rechazo pasajero? */
      let ex=false;if(e.creado)try{await rest('GET','/'+ruta(e.pid,e.uid));ex=true}catch(y){if(y.code==='red')ex=true}
      if(!ex&&E===e){enviando=false;caer('retirado');return}
    }
  }
  enviando=false;if(E===e){pon(K,E);pinta()}
}
const RAZON={retirado:'Ya no se comparte su ubicación: el responsable la desactivó, retiró su acceso o venció el permiso.',sesion:'Ya no se comparte su ubicación: vuelva a entrar en su cuenta y actívela de nuevo.'};
function caer(c){parar(RAZON[c]||'La ubicación dejó de compartirse.')}
function parar(m){
  const e=E;E=null;pon(K,null);clearInterval(reloj);if(vig!=null&&!NAT){navigator.geolocation.clearWatch(vig);vig=null}
  if(NAT)TKNativo.ubicDetener().catch(()=>0);
  if(e&&(e.creado||e.ult)){const l=lee(KF,[]);l.push({p:e.pid,u:e.uid,t:Date.now()});pon(KF,l.slice(-10))}
  avisarFin();pinta();if(m&&window.toast2)toast2(m);
}
/* le dice al responsable que la persona terminó; si no hay señal, se intenta después */
async function avisarFin(){
  const l=lee(KF,[]);if(!l.length||!navigator.onLine)return;
  try{await cargarSDK();const u=B().usuario();if(!u)return;
    for(const x of l.slice())if(x.u!==u.uid||Date.now()-x.t>DIA)l.splice(l.indexOf(x),1);else try{await quitar(x.p+'/contacto/'+x.u).catch(e=>{if(e.code!=='no')throw e});await escribir(x.p,x.u,{fin:true},false,true);l.splice(l.indexOf(x),1)}catch(e){if(e.code!=='red')l.splice(l.indexOf(x),1)}
  }catch(e){}
  pon(KF,l.length?l:null);
}
/* borra lo enviado a los mapas indicados (al eliminar la cuenta) */
const borrarMias=async l=>{const u=B()&&B().usuario();if(u)for(const p of l)if(!/^d:/.test(p)){await borrarDoc(p,u.uid).catch(()=>0);for(let i=1,n=Math.min(20,lee('tkabi-emer-n',0));i<=n;i++)await quitar(p+'/emerg/'+u.uid+'_'+i).catch(()=>0)}};

/* ---------- pantalla de quien está en campo ---------- */
const CSS=`
#tkuc{position:absolute;left:10px;top:56px;z-index:890;display:flex;align-items:center;gap:8px;min-height:44px;max-width:min(68vw,330px);padding:4px 15px 4px 11px;border:0;border-radius:22px;background:var(--card);color:var(--pri);font:700 14px/1.2 system-ui,sans-serif;text-align:left;box-shadow:0 1px 6px #0006;cursor:pointer}
#tkuc[hidden]{display:none}#tkuc svg{flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#tkuc small{display:block;font-weight:500;font-size:12px;opacity:.85}
#tkuc.si{background:#1f6b45;color:#fff}#tkuc.mal{background:#8a5a00;color:#fff}
/* mientras comparte queda solo un ícono: verde si todo va bien, ámbar si no hay señal */
#tkuc.mio:not(.abre){width:44px;padding:0;justify-content:center;border-radius:50%;opacity:.82}#tkuc.mio:not(.abre)>span{display:none}#tkuc.mio:active,#tkuc.mio:focus-visible{opacity:1}
#tkuc i{position:absolute;right:0;top:0;width:13px;height:13px;box-sizing:border-box;border-radius:50%;border:2px solid #fff;background:#3ddc84}#tkuc.mal i{background:#ffb300}#tkuc.abre i{display:none}
@media(prefers-reduced-motion:no-preference){#tkuc.si i{animation:tkpu 2.4s ease-in-out infinite}@keyframes tkpu{50%{transform:scale(.6)}}}
body.conub .leaflet-top.leaflet-left{margin-top:58px}
dialog#tkud{width:min(94vw,430px);max-height:90vh;overflow:auto;border:0;border-radius:20px;padding:20px;background:var(--card);color:var(--ink)}dialog#tkud::backdrop{background:#0009}
#tkud h2{margin:0 0 8px;font:700 20px/1.25 system-ui,sans-serif;overflow-wrap:anywhere}#tkud p{margin:0 0 10px;font-size:15px;line-height:1.45}#tkud ul{margin:0 0 12px;padding-left:20px;font-size:15px;line-height:1.45}#tkud li{margin:0 0 5px}
#tkud .m{color:var(--mut);font-size:14px}#tkud .er{all:unset;display:block;color:#c92a2a;font-size:14.5px;margin:0 0 10px}#tkud .er:empty{display:none}
.tkb{display:block;width:100%;min-height:50px;margin:8px 0 0;border:0;border-radius:13px;background:var(--bg);color:var(--ink);font:700 15.5px system-ui,sans-serif;cursor:pointer;text-align:center;text-decoration:none;box-sizing:border-box;padding:14px 12px;line-height:22px}
.tkb.p{background:var(--pri);color:var(--onpri)}.tkb.d{color:#c92a2a}.tkb:disabled{opacity:.5;cursor:default}
#tkuc:focus-visible,.tkb:focus-visible,#tkpp button:focus-visible,#tkpb:focus-visible{outline:3px solid var(--acc);outline-offset:1px}`;
const estilo=()=>{if(document.getElementById('tkubs'))return;const s=document.createElement('style');s.id='tkubs';s.textContent=CSS+CSS2;document.head.appendChild(s)};
const ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="2.500"/><path d="M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11z"/><path d="M3 6.500a10 10 0 0 0 0 7M21 6.500a10 10 0 0 1 0 7"/></svg>';
let abre=0; /* al activarla se lee completo unos segundos y luego se encoge */
function pinta(){
  if(!V)return;const mio=activo()&&E.pid===V.pid,ver=mio||V.ubi;chip.hidden=!ver;document.body.classList.toggle('conub',ver);if(!ver)return;
  const mal=mio&&E.sin&&(!E.ult||Date.now()-E.ult>T_QUI),est=mio?(E.ult?'Enviada '+hace(E.ult):E.sin?'Sin señal: se enviará después':'Buscando su posición…'):'';
  chip.className=mio?'mio '+(mal?'mal':'si')+(Date.now()<abre?' abre':''):'';
  if(mio)chip.setAttribute('aria-label','Compartiendo su ubicación. '+est+(mal?'. Sin señal':'')+'. Toque para ver o detener');else chip.removeAttribute('aria-label');
  chip.innerHTML=ICO+'<span>'+(mio?'Compartiendo ubicación<small>'+est+'</small>':'Compartir mi ubicación')+'</span>'+(mio?'<i></i>':'');
}
function ventana(h,on){
  if(!dlg){dlg=document.createElement('dialog');dlg.id='tkud';document.body.appendChild(dlg)}
  dlg.innerHTML=h;dlg.onclick=e=>{if(e.target===dlg){dlg.close();return}const b=e.target.closest('[data-u]');if(!b)return;if(b.dataset.u==='x')dlg.close();else on(b.dataset.u,b)};if(!dlg.open)dlg.showModal();
}
const err=t=>{const e=dlg.querySelector('.er');if(e)e.textContent=t};
const NO='<button type="button" class="tkb" data-u="x">Ahora no</button>';
async function tocar(){
  if(activo()&&E.pid===V.pid){suya();return}
  if(activo()){ventana('<h2>Ya comparte su ubicación</h2><p>La está enviando al responsable de «'+esc(E.nomP)+'». Deténgala para compartirla en este mapa.</p><button type="button" class="tkb d" data-u="d">Detener la otra</button>'+NO,()=>{parar('');dlg.close();tocar()});return}
  ventana('<h2>Compartir mi ubicación</h2><p>Revisando su cuenta…</p>'+NO,()=>0);
  try{
    await cargarSDK();const u=B().usuario();
    if(!u||u.anonimo){
      ventana('<h2>Entre con su cuenta</h2><p>Para que el responsable sepa quién es, la ubicación solo se comparte con una cuenta y un perfil. Para ver el mapa no hace falta.</p><a class="tkb p" href="../?volver='+encodeURIComponent(location.search)+'">Entrar o crear cuenta</a>'+NO,()=>0);return}
    if(!u.verificado){confirmar(u);return}
    const p=await B().perfil(u.uid);
    if(!p||String(p.nom||'').length<2){ventana('<h2>Complete su perfil</h2><p>Falta su nombre. Es lo que verá el responsable del mapa.</p><a class="tkb p" href="../?volver='+encodeURIComponent(location.search)+'">Completar mis datos</a>'+NO,()=>0);return}
    ventana('<h2>¿Compartir su ubicación?</h2><p>La recibirá <b>solo el responsable de «'+esc(V.nom)+'»</b>. Las demás personas que ven el mapa no la reciben.</p><ul><li>Verá su nombre ('+esc(p.nom)+(p.org?', '+esc(p.org):'')+'), su posición y el recorrido desde que la active.</li><li>'+(NAT?'Tkabi App recopila su ubicación <b>incluso con la app cerrada o el teléfono bloqueado</b>, hasta que usted la detenga.':'<b>Mantenga este mapa abierto y la pantalla encendida.</b> Con el teléfono bloqueado solo funciona en la app de Android.')+'</li><li>Se envía sola: cada 2 minutos si se mueve y cada 5 si está quieto. Sin señal se guarda y se envía después.</li><li>Termina cuando toque «Detener», o sola a las 12 horas.</li></ul>'+(p.ecn||p.tel?'<label style="display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;font-size:15px;line-height:1.4"><input type="checkbox" id="tkcon" style="width:24px;height:24px;flex:none;margin:0"><span>Mostrarle también '+(p.tel?'mi teléfono':'')+(p.tel&&p.ecn?' y ':'')+(p.ecn?'mi contacto de emergencia ('+esc(p.ecn)+')':'')+' mientras la comparto.</span></label>':'')+'<p class="m">No sustituye la radio ni el control del personal.</p><p class="er" role="alert"></p><button type="button" class="tkb p" data-u="s">Compartir mi ubicación</button>'+NO,async(a,b)=>{
      b.disabled=true;err('');
      try{const ch=dlg.querySelector('#tkcon');await empezar(V,p,!!(ch&&ch.checked));dlg.close();if(E.bat&&!lee('tkabi-bateria',0)){pon('tkabi-bateria',1);ventana('<h2>Un ajuste recomendado</h2><p>Para que el teléfono no detenga el envío con la pantalla bloqueada, ponga la batería de Tkabi App en «Sin restricciones».</p><button type="button" class="tkb p" data-u="a">Abrir ajustes</button><button type="button" class="tkb" data-u="x">Después</button>',()=>{dlg.close();TKNativo.ajustes()})}}
      catch(e){E=null;pon(K,null);b.disabled=false;err(e.message||'No se pudo activar.')}
    });
  }catch(e){ventana('<h2>Compartir mi ubicación</h2><p>'+esc(e.code==='red'?'Se necesita internet para activarla la primera vez. Después sigue funcionando sin señal.':e.message)+'</p><button type="button" class="tkb" data-u="x">Cerrar</button>',()=>0)}
}
function confirmar(u){
  ventana('<h2>Confirme su correo</h2><p>Es un paso único para saber que <b>'+esc(u.email)+'</b> es suyo. Le enviamos un mensaje; toque el enlace que trae y vuelva aquí.</p><p class="er" role="alert"></p><button type="button" class="tkb p" data-u="e">Enviarme el correo</button><button type="button" class="tkb" data-u="y">Ya lo confirmé</button>'+NO,async(a,b)=>{
    b.disabled=true;err('');
    try{if(a==='e'){await TKN.enviarConfirmacion();b.textContent='Correo enviado';err('Revise su bandeja y también el correo no deseado.')}else if(await TKN.revisarConfirmacion())tocar();else{err('Todavía no aparece confirmado. Abra el enlace del correo e intente de nuevo.');b.disabled=false}}
    catch(e){b.disabled=false;err(e.message)}
  });
}
function suya(){
  const e=E,esp=e.ult&&Date.now()-e.ult<MIN;
  ventana('<h2>Está compartiendo su ubicación</h2><p>El responsable de «'+esc(e.nomP)+'» la recibe. '+(e.ult?'Última enviada: '+hace(e.ult)+'.':'Todavía no se envía la primera.')+'</p><p class="m">Se envía sola cada 2 minutos si se mueve, y cada 5 si está quieto. No hace falta tocar nada. Termina '+new Date(e.hasta).toLocaleString('es-CR',{weekday:'long',hour:'numeric',minute:'2-digit'})+'</p><p class="er" role="alert"></p><button type="button" class="tkb p" data-u="y"'+(esp?' disabled':'')+'>'+(esp?'Enviada hace un momento':'Enviar ahora')+'</button><button type="button" class="tkb d" data-u="d">Detener</button><button type="button" class="tkb" data-u="x">Cerrar</button>',async(a,b)=>{
    if(a==='d'){parar('');dlg.close();toast('Ya no comparte su ubicación',3000);return}
    b.disabled=true;b.textContent='Enviando…';const t=e.ult;
    if(NAT){await TKNativo.ubicAhora().catch(()=>0);for(let i=0;i<8&&E&&E.ult===t;i++){await new Promise(r=>setTimeout(r,1000));await paso()}}else await paso(true);
    if(E)b.textContent=E.ult!==t?'Enviada':'Sin señal: se enviará después';
  });
}
/* la página del mapa compartido avisa qué mapa es y si el responsable recibe ubicaciones */
function visor(o){
  const n=!V;V=Object.assign(V||{},o);
  if(n){estilo();window.toast2=t=>toast(t,6000);chip=document.createElement('button');chip.type='button';chip.id='tkuc';chip.onclick=tocar;document.body.appendChild(chip);if(E){if(activo())correr();else parar('')}else avisarFin();setInterval(pinta,20000)}
  pinta();
}
addEventListener('online',()=>{if(E){delete E.no;paso()}else avisarFin()});

/* ================= responsable del mapa ================= */
const CSS2=`
#tkpb{position:absolute;left:10px;top:108px;z-index:890;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 15px 0 11px;border:0;border-radius:22px;background:var(--card);color:var(--pri);font:700 14px system-ui,sans-serif;box-shadow:0 1px 6px #0006;cursor:pointer}
#tkpb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#tkpb b{min-width:22px;padding:2px 6px;border-radius:99px;background:var(--pri);color:var(--onpri);font-size:13px;text-align:center;box-sizing:border-box}
body.conper .leaflet-top.leaflet-left{margin-top:110px}body.nodos #tkpb{display:none}#tkpb{background:var(--pri);color:var(--onpri)}#tkpb b{background:var(--onpri);color:var(--pri)}#tkpb svg circle.lz{fill:#5be08c;stroke:var(--pri);stroke-width:1.500}@media(prefers-reduced-motion:no-preference){#tkpb svg circle.lz{animation:tkpl 2s ease-in-out infinite}@keyframes tkpl{50%{opacity:.25}}}
#tkpp{position:absolute;left:0;right:0;bottom:0;z-index:1250;max-height:62vh;display:flex;flex-direction:column;background:var(--card);color:var(--ink);border-radius:20px 20px 0 0;box-shadow:0 -4px 22px #0005;padding-bottom:env(safe-area-inset-bottom)}
@media(min-width:700px){#tkpp{left:auto;right:14px;bottom:74px;width:380px;border-radius:20px}}
#tkpp[hidden]{display:none}#tkpp header{display:flex;align-items:center;gap:8px;padding:14px 12px 8px 18px}#tkpp h2{flex:1;margin:0;font:700 18px/1.2 system-ui,sans-serif}
#tkpp button{font:600 14.5px system-ui,sans-serif;border:0;border-radius:11px;background:var(--bg);color:var(--ink);min-height:44px;padding:0 13px;cursor:pointer}#tkpp button:disabled{opacity:.5}
#tkpp .c{width:44px;padding:0;border-radius:50%;color:var(--mut);font-size:19px}
#tkpp .l{overflow:auto;padding:0 12px 8px}#tkpp .e{padding:8px 6px 14px;color:var(--mut);font-size:15px;line-height:1.45}
#tkpp .r{display:flex;align-items:center;gap:11px;padding:8px 2px;border-top:1px solid var(--line)}#tkpp .r:first-child{border:0}
#tkpp .r>span{flex:1;min-width:0}#tkpp .r b,#tkpp .r small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#tkpp .r b{font-size:15.5px}#tkpp .r small{font-size:13px;color:var(--mut)}#tkpp .r small.t{color:var(--ink);font-weight:600}
#tkpp .x{color:#c92a2a;background:transparent;padding:0 8px}
#tkpp footer{display:flex;gap:8px;padding:10px 14px 14px;border-top:1px solid var(--line)}#tkpp footer button{flex:1}#tkpp .p{background:var(--pri);color:var(--onpri);font-weight:700}
#tkpp .n{margin:0;padding:0 18px 10px;font-size:13px;line-height:1.35;color:var(--mut)}
.tkav{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--c);color:#fff;font:700 14px/1 system-ui,sans-serif;box-sizing:border-box;border:2.5px solid #fff;box-shadow:0 0 0 1.5px #0008}
.tkav.f{background:#fff;color:var(--c);border-color:var(--c)}
.tkpm{position:absolute;transform:translate(-50%,-19px);display:flex;flex-direction:column;align-items:center;cursor:pointer}.tkpm span{margin-top:3px;background:#fff;color:#111;border-radius:7px;padding:2px 7px;font:700 12px/1.25 system-ui,sans-serif;white-space:nowrap;text-align:center;box-shadow:0 0 0 1px #0007}.tkpm small{display:block;font-weight:500;font-size:11px}`;
let R=null;
const color=x=>x.fin?'#5c6b63':Date.now()-x.tg<=20*MIN?'#2b8a3e':Date.now()-x.tg<=45*MIN?'#c77700':'#c92a2a';
/* nombre y primer apellido («Ana María Mora Solís» → Ana Mora) */
const corto=n=>{const p=String(n||'?').trim().split(/\s+/);return p.length>1?[p[0],p[p.length>2?p.length-2:1]]:p};
const inic=n=>corto(n).map(x=>x[0]||'').join('').toUpperCase(),hayApellido=n=>corto(n).join(' ');
/* los datos vienen de otros teléfonos: solo se aceptan números y texto (que se muestra escapado) */
const sano=x=>isFinite(x.lat)&&isFinite(x.lng)&&Math.abs(x.lat)<=90&&Math.abs(x.lng)<=180;
function mando(o){ /* {pid, map} · en el mapa del proyecto, solo para el dueño */
  R={pid:o.pid,map:o.map,l:lee('tkabi-per:'+o.pid,[]),on:!!lee('tkabi-per-on:'+o.pid,0),g:L.layerGroup(),rec:false,ult:0,lleno:0};estilo();
  if(!o.map.getPane('per')){o.map.createPane('per').style.zIndex=640}
  if(R.on)encender();
}
function encender(){
  if(R.b)return;document.body.classList.add('conper');R.g.addTo(R.map);
  R.b=document.createElement('button');R.b.type='button';R.b.id='tkpb';R.b.onclick=()=>panelP(true);document.body.appendChild(R.b);
  clearInterval(R.tm);R.tm=setInterval(()=>{if(!document.hidden)traer(false)},MIN);dibuja();traer(true);
}
function apagar(){if(R.b){R.b.remove();R.b=null}clearInterval(R.tm);R.g.clearLayers();R.g.remove();document.body.classList.remove('conper');panelP(false)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&R&&R.on&&Date.now()-R.ult>45000)traer(false)});
async function traer(todo){
  if(R.oc)return;R.oc=true;const q=R;
  try{
    await cargarSDK();if(!B().usuario())throw falla('Entre con su cuenta para recibir ubicaciones.','sesion');
    todo=todo||Date.now()-q.lleno>30*MIN; /* de vez en cuando se lee todo, para notar a quien ya no está */
    const l=(await listar(q.pid,todo?0:q.l.reduce((m,x)=>Math.max(m,x.t||0),0))).filter(sano),m=new Map((todo?[]:q.l).map(x=>[x.id,x]));l.forEach(x=>m.set(x.id,x));
    q.l=[...m.values()];if(todo){q.lleno=Date.now();
      /* a las 24 horas de terminar, lo recibido se borra de la nube */
      for(const x of q.l.slice()){const f=x.fin?x.t:Math.max(x.t,Math.min(x.ini+HORAS,Date.now()));if(Date.now()-f>DIA){await borrarDoc(q.pid,x.id).catch(()=>0);q.l.splice(q.l.indexOf(x),1)}}}
    if(todo)q.con=Object.fromEntries((await listar(q.pid,0,'contacto').catch(()=>[])).map(x=>[x.id,x]));
    q.err='';q.ult=Date.now();pon('tkabi-per:'+q.pid,q.l);
  }catch(e){q.err=e.code==='no'?'La nube no permitió leer las ubicaciones. Solo puede verlas el dueño del proyecto.':e.message}
  q.oc=false;dibuja();
}
const orden=()=>R.l.slice().sort((a,b)=>(a.fin?1:0)-(b.fin?1:0)||b.tg-a.tg);
function dibuja(){
  if(!R||!R.b)return;const act=R.l.filter(x=>!x.fin);
  R.b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.200"/><path d="M3 20c0-3.800 2.500-6 6-6s6 2.200 6 6M16 5.200a3.200 3.200 0 0 1 0 5.800M17.500 14.400c2.200.7 3.500 2.700 3.500 5.600"/><circle class="lz" cx="20" cy="4" r="3.600"/></svg><span>Personal</span><b>'+act.length+'</b>';R.b.setAttribute('aria-label','Recibiendo ubicaciones. Personal en campo: '+act.length);
  R.g.clearLayers();
  orden().reverse().forEach(x=>{
    const c=color(x),t=R.rec||R.sel===x.id?trazo(x.pts):[];
    if(t.length>1){const q=t.map(y=>[y[0],y[1]]).concat([[x.lat,x.lng]]);L.polyline(q,{color:'#fff',weight:6,opacity:.8,interactive:false}).addTo(R.g);L.polyline(q,{color:c,weight:3,dashArray:'6 5',interactive:false}).addTo(R.g)}
    if(x.fin&&R.sel!==x.id)return;
    L.marker([x.lat,x.lng],{pane:'per',icon:L.divIcon({className:'',iconSize:[0,0],html:'<div class="tkpm" style="--c:'+c+'"><i class="tkav" style="font-style:normal">'+esc(inic(x.nom))+'</i><span>'+esc(hayApellido(x.nom))+'<small>'+hace(x.tg)+'</small></span></div>'})}).on('click',()=>{R.sel=R.sel===x.id?null:x.id;dibuja()}).addTo(R.g);
  });
  lista();
}
const tl=t=>/^\+[1-9][0-9]{7,14}$/.test(t||'')?'<a style="color:var(--pri)" href="tel:'+t+'">'+t+'</a>':'';
function contacto(x){const c=(R.con||{})[x.id];return!c||x.fin?'':(tl(c.tel)?'<small>Tel. '+tl(c.tel)+'</small>':'')+(c.ecn?'<small style="white-space:normal">Emergencia: '+esc(c.ecn)+(c.ecr?' ('+esc(c.ecr)+')':'')+' '+tl(c.ecc)+(c.ecm?' '+esc(c.ecm):'')+'</small>':'')}
function lista(){
  const P=document.getElementById('tkpp');if(!P||P.hidden)return;const y=P.querySelector('.l').scrollTop;
  P.querySelector('.l').innerHTML=(R.err?'<div class="e">'+esc(R.err)+'</div>':'')+(orden().map(x=>'<div class="r" data-i="'+esc(x.id)+'"><i class="tkav'+(x.fin?' f':'')+'" style="--c:'+color(x)+';font-style:normal">'+esc(inic(x.nom))+'</i><span><b>'+esc(x.nom)+'</b>'+(x.org?'<small>'+esc(x.org)+'</small>':'')+'<small class="t">'+(x.fin?'Terminó, '+hace(x.tg):hace(x.tg).replace('h','H')+', ±'+Math.round(x.ac||0)+' m')+'</small>'+contacto(x)+'</span><button type="button" data-p="v">Ver</button><button type="button" class="x" data-p="q" aria-label="Retirar a '+esc(x.nom)+'">Retirar</button></div>').join('')||(R.err?'':'<div class="e">Todavía nadie comparte su ubicación. Las personas con el código QR de este mapa verán el botón «Compartir mi ubicación»; necesitan una cuenta con el correo confirmado.</div>'));
  P.querySelector('.l').scrollTop=y;P.querySelector('.rv').textContent='Se actualiza sola cada minuto'+(R.ult?' (revisada '+hace(R.ult)+').':'.');P.querySelector('[data-p=r]').textContent=R.rec?'Ocultar recorridos':'Ver recorridos';
}
function panelP(v){
  let P=document.getElementById('tkpp');if(!P&&!v)return;
  if(!P){
    P=document.createElement('section');P.id='tkpp';P.setAttribute('aria-label','Personal en campo');
    P.innerHTML='<header><h2>Personal en campo</h2><button type="button" data-p="a">Actualizar</button><button type="button" class="c" data-p="c" aria-label="Cerrar">✕</button></header><p class="n"><b class="rv"></b> Verde: hasta 20 min. Naranja: hasta 45 min. Rojo: más de 45 min, puede estar sin señal. No sustituye la radio.</p><div class="l"></div><footer><button type="button" data-p="r">Ver recorridos</button><button type="button" data-p="o">Dejar de recibir</button></footer>';
    document.body.appendChild(P);
    P.onclick=async e=>{
      const b=e.target.closest('[data-p]');if(!b)return;const a=b.dataset.p,w=b.closest('.r'),x=w&&R.l.find(z=>z.id===w.dataset.i);
      if(a==='c')panelP(false);
      else if(a==='a'){b.disabled=true;await traer(true);b.disabled=false}
      else if(a==='r'){R.rec=!R.rec;dibuja()}
      else if(a==='v'){R.sel=x.id;R.map.setView([x.lat,x.lng],Math.max(R.map.getZoom(),16));if(innerWidth<700){panelP(false);R.map.panBy([0,0])}dibuja()}
      else if(a==='q'){if(!confirm('¿Retirar a '+x.nom+'?\n\nSe borra su ubicación y deja de tener acceso a este mapa. Podría volver a entrar si tiene un código QR vigente.'))return;b.disabled=true;try{await rest('DELETE','/proyectos/'+R.pid+'/union/'+x.id);await borrarDoc(R.pid,x.id);R.l=R.l.filter(z=>z!==x);pon('tkabi-per:'+R.pid,R.l);dibuja()}catch(z){b.disabled=false;alert(z.message)}}
      else if(a==='o'){if(!confirm('¿Dejar de recibir ubicaciones?\n\nSe detiene el envío de todas las personas y se borra de la nube lo recibido.'))return;b.disabled=true;try{await activar(false)}catch(z){alert(z.message)}b.disabled=false}
    };
  }
  P.hidden=!v;if(v){lista();traer(false)}
}
async function activar(v){
  await cargarSDK();if(!B().usuario())throw falla('Entre con su cuenta primero.','sesion');
  await rest('PATCH','/proyectos/'+R.pid+'?updateMask.fieldPaths=ubi&currentDocument.exists=true',{fields:{ubi:{booleanValue:v}}});
  if(!v)await borrarUbic(R.pid);
  R.on=v;pon('tkabi-per-on:'+R.pid,v?1:null);if(v){encender();panelP(true)}else{R.l=[];apagar()}
}
window.TKUBI={visor,mando,activar,borrarTodas,borrarMias,parar:()=>{if(E)parar('')},activo,
  hayMando:()=>!!R,recibe:()=>!!(R&&R.on),abrir:()=>panelP(true),cerrar:()=>{const P=document.getElementById('tkpp');if(P&&!P.hidden){panelP(false);return true}return false},
  _r:{LLAVE,rest,aV,deD,sdk:cargarSDK,esc,hace,lee,pon,NOM},_:{sumar,cadena,trazo,hace,inic}};
})();
