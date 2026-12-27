/* Tkabi · Mapa General en el Google Drive de la persona (opcional).
   Permiso «drive.file»: Tkabi solo ve los archivos que él mismo crea, no el resto del Drive.
   En Drive queda la carpeta «Tkabi App» con «Mapa General.tkabi» y las fotos. No pasa por la nube de Tkabi.
   Siempre se une con lo que haya en Drive (TKCAR.unir), así varios dispositivos no se pisan. */
(function(){
'use strict';
if(window.TKDRIVE||typeof TKP==='undefined'||!TKP.act().gen)return;
const CLIENTE='126208353882-qnlic0ecsj3af6r4ptiufnu8fa5hpb1q.apps.googleusercontent.com',PERM='https://www.googleapis.com/auth/drive.file';
const API='https://www.googleapis.com/drive/v3/files',SUB='https://www.googleapis.com/upload/drive/v3/files',DIR='application/vnd.google-apps.folder';
const K='tkabi-drive:'+TKP.act().id,KT='tkabi-dt:'+TKP.act().id,NAT=!!(window.TKNativo&&TKNativo.driveToken);
let E={},T=null,ocupado=false,otra=false,tm=0,estado='',mal=false;
try{E=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
const guardarE=()=>{try{localStorage.setItem(K,JSON.stringify(E))}catch(e){}};
try{T=JSON.parse(sessionStorage.getItem(KT)||'null')}catch(e){}
const err=(m,c)=>Object.assign(new Error(m),{code:c||''});
const decir=(t,m)=>{estado=t;mal=!!m;TKCAR.refrescar&&TKCAR.refrescar()};

/* ---------- permiso ---------- */
let gis=null;
function cargarGIS(){
  return gis||(gis=new Promise((ok,no)=>{if(window.google&&google.accounts&&google.accounts.oauth2)return ok();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=ok;s.onerror=()=>{gis=null;no(err('No se pudo abrir Google. Revise su internet.','red'))};document.head.appendChild(s)}));
}
const vigente=()=>T&&T.exp>Date.now()+60000;
const poner=(t,s)=>{T={t,exp:Date.now()+(s||3000)*1000};try{sessionStorage.setItem(KT,JSON.stringify(T))}catch(e){}return t};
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
function olvidar(){const t=T&&T.t;T=null;try{sessionStorage.removeItem(KT)}catch(e){}if(NAT&&t)return TKNativo.driveOlvidar(t).catch(()=>0);return Promise.resolve()}
async function pedir(u,o,rep){
  const t=await permiso(false);let r;
  try{r=await fetch(u,Object.assign({},o,{headers:Object.assign({Authorization:'Bearer '+t},o&&o.headers)}))}catch(e){throw err('Sin internet.','red')}
  if(r.status===401){await olvidar();if(!rep)return pedir(u,o,true);throw err('','sinpermiso')}
  if(!r.ok){
    const x=await r.text().catch(()=>'');
    if(/accessNotConfigured|SERVICE_DISABLED|has not been used/.test(x))throw err('Google Drive todavía no está activado para Tkabi. Avise al administrador.','config');
    if(/storageQuota/.test(x))throw err('Su Google Drive está lleno.','lleno');
    if(r.status===403&&/insufficient|PERMISSION_DENIED/i.test(x)){await olvidar();throw err('','sinpermiso')}
    throw err('Google Drive respondió con un error ('+r.status+').','http');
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

/* ---------- sincronizar ---------- */
const fotosDe=m=>new Set(m.marks.concat(m.areas).flatMap(x=>TKF.lista(x)));
async function sinc(inter){
  if(!E.on&&!inter)return;
  if(ocupado){otra=true;return}
  ocupado=true;clearTimeout(tm);
  try{
    await permiso(inter);E.on=1;guardarE();decir('Sincronizando…');
    const l=await lista(),mp=tipo(l,'map'),fo={};tipo(l,'foto').forEach(f=>{fo[f.appProperties.f]=f.id});
    let dir=tipo(l,'dir')[0];
    if(!dir)dir=await(await pedir(API+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Tkabi App',mimeType:DIR,appProperties:{t:'dir'}})})).json();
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
