/* Tkabi · Google Drive de la persona (opcional): guarda el Mapa General y comparte mapas de incendio con un enlace.
   Permiso «drive.file»: Tkabi solo ve los archivos que él mismo crea, no el resto del Drive.
   En Drive queda la carpeta «Tkabi App» con «Mapa General.tkabi» y las fotos. No pasa por la nube de Tkabi.
   Siempre se une con lo que haya en Drive (TKCAR.unir), así varios dispositivos no se pisan. */
(function(){
'use strict';
if(window.TKDRV||typeof TKP==='undefined')return;
const CLIENTE='126208353882-qnlic0ecsj3af6r4ptiufnu8fa5hpb1q.apps.googleusercontent.com',PERM='https://www.googleapis.com/auth/drive.file';
const API='https://www.googleapis.com/drive/v3/files',SUB='https://www.googleapis.com/upload/drive/v3/files',DIR='application/vnd.google-apps.folder';
const NAT=!!(window.TKNativo&&TKNativo.driveToken);
/* el permiso temporal es de la cuenta de Tkabi que lo pidió */
const cta=()=>TKP.gen(),kt=()=>'tkabi-dt:'+cta();
let T=null;
const err=(m,c)=>Object.assign(new Error(m),{code:c||''});

/* ---------- permiso ---------- */
let gis=null;
function cargarGIS(){
  return gis||(gis=new Promise((ok,no)=>{if(window.google&&google.accounts&&google.accounts.oauth2)return ok();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=ok;s.onerror=()=>{gis=null;no(err('No se pudo abrir Google. Revise su internet.','red'))};document.head.appendChild(s)}));
}
const vigente=()=>{if(!T||T.c!==cta()){T=null;try{T=JSON.parse(sessionStorage.getItem(kt())||'null')}catch(e){}if(T)T.c=cta()}return T&&T.exp>Date.now()+60000};
const poner=(t,s)=>{T={t,c:cta(),exp:Date.now()+(s||3000)*1000};try{sessionStorage.setItem(kt(),JSON.stringify(T))}catch(e){}return t};
async function permiso(inter){
  if(vigente())return T.t;
  if(NAT){const r=await TKNativo.driveToken(!!inter);return poner(r,3000)}
  if(!inter)throw err('','sinpermiso'); /* en la web Google exige un toque para renovar el permiso, cada hora */
  await cargarGIS();
  return new Promise((ok,no)=>{
    google.accounts.oauth2.initTokenClient({client_id:CLIENTE,scope:PERM,prompt:'',
      callback:r=>{if(r.error||!r.access_token)no(err('Google no dio el permiso.','cancelado'));else if(!google.accounts.oauth2.hasGrantedAllScopes(r,PERM))no(err('Falta marcar la casilla que permite a Tkabi guardar en Drive.','cancelado'));else ok(poner(r.access_token,+r.expires_in))},
      error_callback:e=>no(err(e&&e.type==='popup_failed_to_open'?'El navegador bloqueó la ventana de Google. Permita las ventanas emergentes.':'Se canceló el permiso de Google.','cancelado'))}).requestAccessToken();
  });
}
function olvidar(){const t=T&&T.t;T=null;try{sessionStorage.removeItem(kt())}catch(e){}if(NAT&&t)return TKNativo.driveOlvidar(t).catch(()=>0);return Promise.resolve()}
async function pedir(u,o,rep){
  const t=await permiso(false);let r;
  try{r=await fetch(u,Object.assign({},o,{headers:Object.assign({Authorization:'Bearer '+t},o&&o.headers)}))}catch(e){throw err('Sin internet.','red')}
  if(r.status===401){await olvidar();if(!rep)return pedir(u,o,true);throw err('','sinpermiso')}
  if(!r.ok){
    const x=await r.text().catch(()=>'');
    if(/accessNotConfigured|SERVICE_DISABLED|has not been used/.test(x))throw err('Google Drive todavía no está activado para Tkabi. Avise al administrador.','config');
    if(/storageQuota/.test(x))throw err('Su Google Drive está lleno.','lleno');
    if(o&&o.pub)throw err('Google no permitió compartir este archivo con un enlace. Suele pasar con cuentas de trabajo o universidad: use una cuenta personal de Google.','nopublico');
    if(r.status===403&&/insufficient|PERMISSION_DENIED/i.test(x)){await olvidar();throw err('','sinpermiso')}
    throw Object.assign(err('Google Drive respondió con un error ('+r.status+').','http'),{st:r.status});
  }
  return r;
}

/* ---------- archivos ---------- */
async function lista(){
  let l=[],p='';
  do{const j=await(await pedir(API+'?spaces=drive&pageSize=1000&q='+encodeURIComponent('trashed=false')+'&fields='+encodeURIComponent('nextPageToken,files(id,md5Checksum,createdTime,appProperties)')+(p?'&pageToken='+encodeURIComponent(p):''))).json();l=l.concat(j.files||[]);p=j.nextPageToken||''}while(p);
  return l.sort((a,b)=>a.createdTime<b.createdTime?-1:1);
}
const tipo=(l,t)=>l.filter(f=>(f.appProperties||{}).t===t);
async function crear(meta,blob){
  const b='tk'+Math.random().toString(36).slice(2),c=new Blob(['--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+b+'\r\nContent-Type: '+(blob.type||'application/octet-stream')+'\r\n\r\n',blob,'\r\n--'+b+'--']);
  return(await pedir(SUB+'?uploadType=multipart&fields=id,md5Checksum',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body:c})).json();
}
const aPapelera=id=>pedir(API+'/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"trashed":true}'});

async function carpetaTk(l){
  return tipo(l||await lista(),'dir')[0]||(await pedir(API+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Tkabi App',mimeType:DIR,appProperties:{t:'dir'}})})).json();
}

/* ---------- compartir el mapa de un proyecto ----------
   Una copia del mapa (sin informes ni fotos) queda en el Drive de quien comparte, visible para cualquiera con el enlace. */
const kc=id=>'tkabi-dcomp:'+id;
const comp=id=>{try{return JSON.parse(localStorage.getItem(kc(id))||'null')}catch(e){return null}};
const ponC=(id,o)=>{try{if(o)localStorage.setItem(kc(id),JSON.stringify(o));else localStorage.removeItem(kc(id))}catch(e){}};
const huella=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return s.length+'.'+h};
function mapaDe(id){
  let m=null;try{m=JSON.parse(TKP.leerForm(id,'mapa-incendio')||'null')}catch(e){}
  if(Array.isArray(m))m={areas:m};
  m=Object.assign({areas:[],lines:[],marks:[]},m||{});m.tracks=(m.tracks||[]).filter(t=>!t.rec);delete m.del;return JSON.stringify(m);
}
/* número del responsable para que quien vea el mapa pueda pedirle ayuda por SMS (solo si él lo escribió al compartir) */
const telR=id=>{try{return localStorage.getItem('tkabi-telr:'+id)||''}catch(e){return''}};
const huellaDe=id=>{const i=TKP.info(id);return i?huella(i.nom+'\n'+(telR(id)?telR(id)+'\n':'')+mapaDe(id)):''};
const pend=id=>{const c=comp(id);return!!c&&c.h!==huellaDe(id)};
const enCurso={};
function publicar(id,inter){
  if(enCurso[id])return enCurso[id];
  return enCurso[id]=(async()=>{
    await permiso(inter);
    const nom=TKP.info(id).nom,m=mapaDe(id),tr=telR(id),h=huella(nom+'\n'+(tr?tr+'\n':'')+m),J={'Content-Type':'application/json'};
    const b=new Blob([JSON.stringify({tkabi:1,app:'Tkabi App',nom,mod:Date.now(),telr:tr,datos:{'mapa-incendio':m},fotos:{}})],{type:'application/json'}),arch=nom+' (compartido).tkabi';
    let c=comp(id);
    if(c)try{
      if(c.h!==h)await pedir(SUB+'/'+c.f+'?uploadType=media&fields=id',{method:'PATCH',headers:J,body:b});
      if(c.h!==h||inter)await pedir(API+'/'+c.f+'?fields=id',{method:'PATCH',headers:J,body:JSON.stringify({name:arch,trashed:false})});
    }catch(e){if(e.st!==404)throw e;if(!inter)throw err('El mapa compartido ya no está en su Google Drive.','perdido');c=null}
    if(!c){
      const r=await crear({name:arch,parents:[(await carpetaTk()).id],mimeType:'application/json',appProperties:{t:'comp'}},b);
      try{await pedir(API+'/'+r.id+'/permissions?fields=id',{method:'POST',headers:J,pub:1,body:'{"role":"reader","type":"anyone"}'})}
      catch(e){await aPapelera(r.id).catch(()=>0);throw e}
      /* algunos archivos con enlace público piden además esta clave; si existe, va en el enlace */
      const k=await(await pedir(API+'/'+r.id+'?fields=resourceKey')).json().catch(()=>({}));
      c={f:r.id,k:k.resourceKey||''};
    }
    c={f:c.f,k:c.k||'',h,t:Date.now()};ponC(id,c);return{url:urlD(c),t:c.t};
  })().finally(()=>{delete enCurso[id]});
}
const urlD=c=>location.origin+location.pathname.replace(/index\.html$/,'').replace(/mapa\/$/,'')+'ver/?d='+c.f+(c.k?'&r='+encodeURIComponent(c.k):'');
async function dejar(id){
  const c=comp(id);if(!c)return;await permiso(true);
  try{
    try{await pedir(API+'/'+c.f+'/permissions/anyoneWithLink',{method:'DELETE'})}catch(e){if(e.st!==404)throw e}
    await aPapelera(c.f);
  }catch(e){if(e.st!==404)throw e}
  ponC(id,null);
}
/* sube solo lo que cambió y solo si Google no necesita un toque: en la app siempre; en la web, durante una hora desde el último permiso */
const puedeSolo=()=>NAT||vigente();
let tc=0,ultC=0;
async function alDia(){
  clearTimeout(tc);tc=0;if(!navigator.onLine||!puedeSolo())return;let n=0;
  for(const p of TKP.lista())if(pend(p.id))try{await publicar(p.id,false);n++}catch(e){break}
  ultC=Date.now();if(n)dispatchEvent(new Event('tkdrv'));
}
let avis=false;
function programarC(){
  const a=TKP.act();if(tc||a.gen||a.ws||!comp(a.id))return;
  if(!puedeSolo()){if(!avis&&typeof toast==='function'){avis=true;setTimeout(()=>{if(pend(a.id))toast('Este mapa está compartido. Para que los demás vean sus cambios, toque «Más» y «Enviar cambios al mapa compartido».',6000)},1500)}return}
  tc=setTimeout(alDia,Math.max(8000,ultC+60000-Date.now()));
}
window.TKDRV={publicar,dejar,alDia,programar:programarC,puedeSolo:()=>!!puedeSolo(),comp,pend,url:id=>{const c=comp(id);return c?urlD(c):''},preparar:()=>{if(!NAT)cargarGIS().catch(()=>0)}};
addEventListener('online',alDia);setTimeout(alDia,2500);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&tc)alDia()});

/* ================= Mapa General: sincronización con Drive ================= */
if(!TKP.act().gen)return;
const K='tkabi-drive:'+TKP.act().id;
let E={},ocupado=false,otra=false,tm=0,estado='',mal=false;
try{E=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
const guardarE=()=>{try{localStorage.setItem(K,JSON.stringify(E))}catch(e){}};
const decir=(t,m)=>{estado=t;mal=!!m;TKCAR.refrescar&&TKCAR.refrescar()};
const fotosDe=m=>new Set(m.marks.concat(m.areas).flatMap(x=>TKF.lista(x)));
async function sinc(inter){
  if(!E.on&&!inter)return;
  if(ocupado){otra=true;return}
  ocupado=true;clearTimeout(tm);
  try{
    await permiso(inter);E.on=1;guardarE();decir('Sincronizando…');
    const l=await lista(),mp=tipo(l,'map'),fo={};tipo(l,'foto').forEach(f=>{fo[f.appProperties.f]=f.id});
    const dir=await carpetaTk(l);
    let rem=null,igual=mp.length===1&&E.md5===mp[0].md5Checksum;
    if(!(igual&&E.fir===TKCAR.firma(M))){
      for(const f of mp){
        let o=null;try{o=await(await pedir(API+'/'+f.id+'?alt=media')).json()}catch(e){if(e.code)throw e}
        let m=null;try{m=JSON.parse(o.datos['mapa-incendio'])}catch(e){throw err('El archivo «Mapa General.tkabi» de su Drive está dañado. Quítelo de la carpeta «Tkabi App» y sincronice de nuevo.','dano')}
        rem=rem?TKCAR.unir(rem,m):TKCAR.norm(m);
      }
      /* desde aquí hasta «subir» no hay esperas: nada se pierde si se está dibujando */
      if(rem&&TKCAR.firma(TKCAR.unir(M,rem))!==TKCAR.firma(M))TKCAR.aplicar(TKCAR.unir(M,rem));
      const fir=TKCAR.firma(M);
      if(!rem||mp.length>1||fir!==TKCAR.firma(rem)){
        const b=new Blob([JSON.stringify({tkabi:1,nom:'Mapa General',datos:{'mapa-incendio':JSON.stringify(TKCAR.subible(M))},fotos:{}})],{type:'application/json'});
        const r=mp.length?await(await pedir(SUB+'/'+mp[0].id+'?uploadType=media&fields=id,md5Checksum',{method:'PATCH',headers:{'Content-Type':'application/json'},body:b})).json()
          :await crear({name:'Mapa General.tkabi',parents:[dir.id],mimeType:'application/json',appProperties:{t:'map'}},b);
        for(const f of mp.slice(1))await aPapelera(f.id);
        E.md5=r.md5Checksum;
      }else E.md5=mp[0].md5Checksum;
      E.fir=fir;guardarE();
    }
    /* fotos: cada una es un archivo; se suben o bajan solo las que faltan */
    const us=fotosDe(M);let n=0,baj=false;
    for(const i of us){
      const b=await fget(i);
      if(b&&!fo[i]){decir('Guardando fotos… '+(++n));await crear({name:'foto-'+i+'.jpg',parents:[dir.id],mimeType:'image/jpeg',appProperties:{t:'foto',f:i}},b)}
      else if(!b&&fo[i]){decir('Trayendo fotos… '+(++n));await fput(i,await(await pedir(API+'/'+fo[i]+'?alt=media')).blob());baj=true}
    }
    const ah=fotosDe(M);for(const i of Object.keys(fo))if(!us.has(i)&&!ah.has(i))await aPapelera(fo[i]);
    E.t=Date.now();delete E.er;guardarE();decir('');
    if(E.fir!==TKCAR.firma(M))programar();
  }catch(e){
    if(e.code==='sinpermiso'){E.er='p';decir(NAT?'Toque «Sincronizar» para renovar el permiso de Google.':'Toque «Sincronizar» para continuar.')}
    else{E.er='e';decir((e.message||'No se pudo sincronizar.')+(e.code==='red'?' Sus datos están guardados aquí y se sincronizarán después.':''),e.code!=='red')}
    guardarE();if(inter&&e.code!=='red'&&e.message)toast(e.message,6000);
  }
  ocupado=false;TKCAR.refrescar&&TKCAR.refrescar();if(otra){otra=false;programar()}
}
function programar(){if(!E.on)return;clearTimeout(tm);tm=setTimeout(()=>sinc(false),6000)}
async function salir(){
  if(!confirm('¿Desconectar Google Drive?\n\nLo que ya está guardado en su Drive se conserva, y su mapa sigue en este dispositivo.'))return;
  const t=T&&T.t;if(t)try{await fetch('https://oauth2.googleapis.com/revoke?token='+encodeURIComponent(t),{method:'POST',mode:'no-cors'})}catch(e){}
  await olvidar();E={};guardarE();clearTimeout(tm);decir('');
}
const hora=t=>new Date(t).toLocaleString('es-CR',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
window.TKDRIVE={sinc,programar,salir,preparar:()=>{if(!NAT)cargarGIS().catch(()=>0)},
  info:()=>({on:!!E.on,txt:estado||(E.t?'Sincronizado: '+hora(E.t):''),mal,ocupado})};
if(E.on){if(!NAT&&!vigente())decir('Toque «Sincronizar» para continuar.');else setTimeout(()=>sinc(false),900)}
addEventListener('online',()=>programar());
document.addEventListener('visibilitychange',()=>{if(E.on&&document.visibilityState==='hidden'&&E.fir!==TKCAR.firma(M))sinc(false)});
})();
