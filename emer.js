/* Tkabi · pedir ayuda. Comunica a quien está en el campo con el responsable del mapa, con cuenta o sin ella. Dos casos:
   «alguien está en peligro» (suena como alarma) y «necesito apoyo» (almuerzo, agua, radio…; tipo 'apoyo', llega como aviso normal).
   No avisa al 9-1-1 ni sustituye a los servicios de emergencia: quien pide puede llamar, o pedirle al responsable que llame.
   Con la nube: un documento por emergencia (proyectos/{p}/emerg/{persona}_{n}); solo lo lee el dueño, que la revisa cada 30 segundos con el mapa abierto.
   Con Google Drive (sin nube): prepara un SMS o WhatsApp al número que dejó el responsable.
   Regla de oro: la pantalla siempre dice el estado real. Nunca dice que la ayuda va en camino. */
(function(){
'use strict';
if(window.TKEMER||!window.TKUBI)return;
const{rest,aV,deD,sdk:cargarSDK,esc,hace,lee,pon,NOM}=TKUBI._r,B=()=>window.TKFB,NAT=window.TKNativo||null,GUA=!!(NAT&&NAT.guardiaIniciar),COLN=!!(NAT&&NAT.emerEncolar);
const CADA=window.TK_EME_T||30000,DIA=864e5,YO='tkabi-emer-yo',COLA='tkabi-emer';
const TIPOS=[['cortadura','Cortadura'],['picadura','Picadura'],['serpiente','Mordedura de serpiente'],['calor','Golpe de calor'],['desmayo','Desmayo'],['quemadura','Quemadura'],['golpe','Golpe o caída'],['humo','Le cuesta respirar'],['atrapados','Atrapados'],['perdidos','Perdidos'],['otra','Otra']];
const RECS=['Paramédico','Camilla','Agua','Vehículo','Más personal','Rescate'];
const APOYO=['Almuerzo','Agua','Radio o baterías','Combustible','Herramientas','Transporte','Relevo','Más personal'],L911='Llamar al 9-1-1';
/* «Llamar al 9-1-1» viaja de primero en «necesitan»: así también lo ven las versiones anteriores */
const apo=o=>o.tipo==='apoyo',pide911=o=>!apo(o)&&String(o.rec||'').startsWith(L911),otros=o=>String(o.rec||'').split(', ').filter(x=>x&&x!==L911).join(', ');
const NO911='Tkabi no avisa al 9-1-1 ni sustituye a los servicios de emergencia.';
const nomT=t=>t==='apoyo'?'Apoyo':(TIPOS.find(x=>x[0]===t)||[0,'Emergencia'])[1];
const reT=/^\+[1-9][0-9]{7,14}$/,reN=/^[\p{L}\p{M}][\p{L}\p{M} .'\u2019-]{1,99}$/u;
const hora=t=>new Date(t).toLocaleTimeString('es-CR',{hour:'numeric',minute:'2-digit'});
const limpio=(s,n)=>String(s||'').replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const telf=s=>{let d=String(s||'').replace(/[^\d+]/g,'');if(/^\d{8}$/.test(d))d='+506'+d;return reT.test(d)?d:''};
const personas=n=>n?(n>=4?'4 o más':String(n)):'No se sabe';
const vibra=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
const AYU='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.600"/><path d="m5.700 5.700 3.700 3.700M14.600 14.600l3.700 3.700M18.300 5.700l-3.700 3.700M9.400 14.600l-3.700 3.700"/></svg>';
const ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500 22 20.500H2z"/><path d="M12 10v5M12 17.800v.200"/></svg>';
const CSS=`
#tkeb,#tkea{position:absolute;z-index:901;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 17px 0 12px;border:2px solid #fff;border-radius:26px;background:#c21f1f;color:#fff;font:700 15.5px/1.2 system-ui,sans-serif;text-align:left;box-shadow:0 2px 9px #0008;cursor:pointer}
#tkeb{left:10px;bottom:calc(60px + env(safe-area-inset-bottom) + 24px);max-width:min(66vw,300px)}#tkea{left:10px;bottom:calc(60px + env(safe-area-inset-bottom) + 24px);white-space:nowrap}
#tkeb svg,#tkea svg,#tkem h2 svg{flex:none;width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#tkeb small{display:block;font-weight:500;font-size:12.5px}
#tkea.ap{background:#1d5c86}#tkeb.ap{background:#1d5c86}#tkeb.v{background:#1f6b45}#tkeb.p{background:#8a5a00}#tkeb[hidden],#tkea[hidden]{display:none}
#tkgb{position:absolute;left:10px;top:108px;z-index:890;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 15px 0 11px;border:0;border-radius:22px;background:var(--pri);color:var(--onpri);font:700 14px system-ui,sans-serif;box-shadow:0 1px 6px #0006;cursor:pointer}#tkgb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#tkgb.sin{background:#8a5a00;color:#fff}#tkgb:focus-visible{outline:3px solid var(--acc);outline-offset:1px}body.conper #tkgb{top:160px}body.nodos #tkgb{display:none}body.congua .leaflet-top.leaflet-left{margin-top:110px}body.congua.conper .leaflet-top.leaflet-left{margin-top:162px}#tkgl{position:absolute;left:0;right:0;top:44px;bottom:calc(var(--dock) + env(safe-area-inset-bottom));z-index:880;pointer-events:none;box-shadow:inset 0 0 0 3px #2f9e5b,inset 0 0 20px #2f9e5b99}#tkgl.sin{box-shadow:inset 0 0 0 3px #d98a00,inset 0 0 20px #d98a0099}
#tkes{position:absolute;left:10px;right:10px;top:56px;z-index:1190;padding:10px 14px;border-radius:12px;background:#8a5a00;color:#fff;font:600 14px/1.35 system-ui,sans-serif}#tkes[hidden]{display:none}
dialog#tkem{width:min(96vw,460px);max-height:94vh;max-height:94dvh;overflow:auto;border:0;border-radius:20px;padding:18px;background:var(--card);color:var(--ink);font-family:system-ui,sans-serif}dialog#tkem::backdrop{background:#000a}
#tkem h2{display:flex;align-items:center;gap:8px;margin:0 0 4px;font:700 21px/1.25 system-ui,sans-serif;color:#c21f1f}#tkem h2.bien{color:#1f6b45}#tkem h2.p{color:#8a5a00}
#tkem h2.ap{color:#1d5c86}#tkem .el{display:block;width:100%;margin:0 0 10px;padding:16px;border:0;border-radius:16px;background:#c21f1f;color:#fff;font:700 19px/1.25 system-ui,sans-serif;text-align:left;cursor:pointer}#tkem .el small{display:block;margin-top:4px;font-weight:500;font-size:14.5px;line-height:1.35}#tkem .el.ap{background:#1d5c86}#tkem .av{padding:10px 12px;border-radius:12px;background:var(--bg);font-size:14px}#tkem .p9{margin:10px 0 0;padding:12px;border-radius:14px;border:2px solid #c21f1f}#tkem .p9 b{display:block;font-size:17px}#tkem .p9 .b{margin-top:10px}#tkem .b.t{justify-content:flex-start;gap:12px;border:2px solid var(--line);text-align:left;font-size:15.5px}#tkem .b.t i{flex:none;width:26px;height:26px;border:2px solid currentColor;border-radius:7px;display:grid;place-items:center;font:700 18px/1 system-ui}#tkem .b.t[aria-pressed=true]{background:#c21f1f;border-color:#c21f1f;color:#fff}#tkem .b.t[aria-pressed=true] i::before{content:"✓"}#tkem .una.ap{border-color:#1d5c86}#tkem.ap .g button[aria-pressed=true]{background:#1d5c86;border-color:#1d5c86}#tkem .b.a{background:#1d5c86;color:#fff}
#tkem p{margin:0 0 10px;font-size:15px;line-height:1.45}#tkem .m{font-size:13.5px;color:var(--mut)}#tkem .h{margin:14px 0 6px;font-weight:700;font-size:15px}
#tkem .er{color:#c21f1f;font-weight:600;font-size:15px;margin:10px 0 0}#tkem .er:empty{display:none}
#tkem .g{display:flex;flex-wrap:wrap;gap:7px}#tkem .g button{min-height:46px;padding:0 14px;border:2px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:600 15px system-ui,sans-serif;cursor:pointer}
#tkem .g button[aria-pressed=true]{background:#c21f1f;border-color:#c21f1f;color:#fff}
#tkem textarea,#tkem input{width:100%;box-sizing:border-box;padding:11px 12px;border:2px solid var(--line);border-radius:12px;background:#fff;color:#111;font:16px/1.4 system-ui,sans-serif}#tkem textarea{min-height:76px;resize:vertical;display:block}
#tkem .dos{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#tkem .b{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;box-sizing:border-box;margin:9px 0 0;padding:8px 12px;border:0;border-radius:13px;background:var(--bg);color:var(--ink);font:700 16px/1.25 system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer}
#tkem .b.r{background:#c21f1f;color:#fff}#tkem .b.k{background:var(--pri);color:var(--onpri)}#tkem .b:disabled{opacity:.55}#tkem .dos .b{margin:0}#tkem .bs{margin-top:9px}
#tkem dl{margin:10px 0 0}#tkem dl div{display:flex;justify-content:space-between;gap:14px;padding:8px 0;border-top:1px solid var(--line);font-size:15px}#tkem dt{color:var(--mut)}#tkem dd{margin:0;text-align:right;overflow-wrap:anywhere;font-weight:600}#tkem dd a{color:var(--pri)}
#tkem .una{border-top:3px solid #c21f1f;padding-top:14px;margin-top:18px}#tkem .una:first-of-type{border:0;margin:0;padding:0}
#tkeb:focus-visible,#tkea:focus-visible,#tkem :focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.tkep{position:absolute;transform:translate(-50%,-20px);display:flex;flex-direction:column;align-items:center;cursor:pointer}.tkep i{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#c21f1f;border:3px solid #fff;box-shadow:0 0 0 2px #c21f1f}.tkep.ap i{background:#1d5c86;box-shadow:0 0 0 2px #1d5c86}.tkep.vi i{background:#8a5a00;box-shadow:0 0 0 2px #8a5a00}.tkep svg{width:21px;height:21px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}.tkep span{margin-top:4px;background:#fff;color:#111;border-radius:7px;padding:2px 7px;font:700 12px/1.25 system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 0 1px #0007}
@media(prefers-color-scheme:dark){#tkem h2,#tkem .er{color:#ff9a90}#tkem h2.bien{color:#86d9ab}#tkem h2.p{color:#f2b95f}#tkem h2.ap{color:#8cc8f0}}
@media(prefers-reduced-motion:no-preference){.tkep:not(.vi):not(.ap) i,#tkea.al{animation:tkel 1.1s ease-in-out infinite}@keyframes tkel{50%{box-shadow:0 0 0 9px #c21f1f55}}}`;
let dlg=null;
function estilo(){if(document.getElementById('tkems'))return;const s=document.createElement('style');s.id='tkems';s.textContent=CSS;document.head.appendChild(s)}
function ventana(h){if(!dlg){dlg=document.createElement('dialog');dlg.id='tkem';document.body.appendChild(dlg)}dlg.oninput=dlg.onclick=dlg.onclose=null;dlg.className='';dlg.innerHTML=h.replace(/m\.\./g,'m.');if(!dlg.open)dlg.showModal();dlg.scrollTop=0;return dlg}
const q=s=>dlg.querySelector(s);

/* ================= quien pide ayuda ================= */
let V=null,bot=null,X=lee(COLA,null),F=null,rel=0,oc=false;
const mia=()=>X&&V&&X.pid===V.pid?X:null;
const guarda=()=>{pon(COLA,X)};
/* datos de la persona: los del perfil si tiene cuenta; si no, los que escribió la última vez */
function yo(){
  const u=B()&&B().usuario&&B().usuario();let p=null;
  if(u&&!u.anonimo)p=lee('tkabi-perfil:'+u.uid,null);
  if(p&&p.p)p=p.p;const g=lee(YO,{});p=p||{};
  return{nom:p.nom||g.nom||'',tel:p.tel||g.tel||'',ecn:p.ecn||'',ecr:p.ecr||'',ecc:p.ecc||'',ecm:p.ecm||''};
}
const mapaG=o=>o.lat==null?'':'https://maps.google.com/?q='+o.lat.toFixed(6)+','+o.lng.toFixed(6);
function texto(o,nomP){
  return(apo(o)?'PIDO APOYO'+(o.rec?': '+o.rec:'')+'. Para: '+(o.cant===1?'1 persona':o.cant?personas(o.cant)+' personas':'no se sabe cuántas personas')+'. '+(o.txt?o.txt+'. ':''):'EMERGENCIA: '+nomT(o.tipo)+'. '+(pide911(o)?'POR FAVOR, LLAME AL 9-1-1. ':'')+'Personas: '+personas(o.cant)+'. '+(o.txt?o.txt+'. ':'')+(otros(o)?'Necesitan: '+otros(o)+'. ':''))+(o.lat!=null?'Ubicación ('+hora(o.tl)+'): '+mapaG(o)+' ':'Sin ubicación GPS. ')+'De: '+(o.nom||'sin nombre')+(o.tel?', '+o.tel:'')+'. Mapa: '+nomP+' (Tkabi App)';
}
const iOS=/iP(hone|ad|od)/.test(navigator.userAgent);
const enlaces=(o,n,t)=>({sms:'sms:'+(t||'')+(iOS?'&':'?')+'body='+encodeURIComponent(texto(o,n)),wa:'https://wa.me/'+(t||'').replace('+','')+'?text='+encodeURIComponent(texto(o,n))});
const ayudaDirecta=(o,gr)=>{const l=enlaces(o,V.nom,V.tel);return'<div class="dos bs"><a class="b'+(gr?' r':'')+'" href="'+esc(l.sms)+'" data-l="sms">Enviar por SMS</a><a class="b" href="'+esc(l.wa)+'" target="_blank" rel="noopener" data-l="wa">WhatsApp</a></div>'+(apo(o)?'':'<a class="b r" href="tel:911">Llamar al 9-1-1</a>')};

function visor(o){
  const n=!V;V=Object.assign(V||{tel:''},o);if(!reT.test(V.tel||''))V.tel='';
  if(n){estilo();bot=document.createElement('button');bot.type='button';bot.id='tkeb';bot.onclick=()=>mia()&&!fin(X)?estado():inicio();document.body.appendChild(bot);
    addEventListener('online',()=>empuja());rel=setInterval(empuja,Math.min(15000,CADA));setInterval(pintaB,20000);empuja()}
  pintaB();
}
const fin=x=>x.can||x.est==='cerrada';
function pintaB(){
  if(!bot)return;const x=mia();bot.className='';
  if(!x||fin(x)){bot.innerHTML=AYU+'<span>Pedir ayuda</span>';return}
  const A=apo(x.o),N=A?'Solicitud':'Emergencia';
  bot.className=x.est==='vista'?'v':x.est==='nueva'?(A?'ap':''):'p';
  bot.innerHTML=(A?AYU:ICO)+'<span>'+(x.est==='vista'?N+' vista<small>'+(x.tv?'Por el responsable, '+hora(x.tv):'Por el responsable')+'</small>':x.est==='nueva'?N+' enviada<small>Todavía no la han visto</small>':N+' SIN ENVIAR<small>Toque para pedirlo por SMS</small>')+'</span>';
}
let gps=null;
function buscarGPS(){
  if(gps!=null||!navigator.geolocation)return;
  gps=navigator.geolocation.watchPosition(p=>{const c=p.coords;F&&(F.gps=[c.latitude,c.longitude,Math.round(c.accuracy),p.timestamp]);pintaLugar()},()=>{if(F&&!F.gps)F.sinGps=true;pintaLugar()},{enableHighAccuracy:true,maximumAge:20000,timeout:30000});
}
const dejaGPS=()=>{if(gps!=null){navigator.geolocation.clearWatch(gps);gps=null}};
function pintaLugar(){
  if(!F||!dlg||!q('#el'))return;
  q('#el').textContent=F.don==='punto'?'Punto elegido en el mapa: '+F.pto[0].toFixed(5)+', '+F.pto[1].toFixed(5):F.gps?'Ubicación lista, con precisión de '+F.gps[2]+' m.':F.sinGps?'No hay señal de GPS o falta el permiso. Toque «Otro punto» y marque el lugar, o descríbalo en el detalle. Puede enviar así.':'Buscando su ubicación… Puede enviar sin esperar.';
  [...dlg.querySelectorAll('[data-d]')].forEach(b=>b.setAttribute('aria-pressed',b.dataset.d===F.don));
}
/* primer paso: los dos casos van separados para que la alarma suene solo cuando hay alguien en peligro */
function inicio(){
  ventana('<h2>'+AYU+'Pedir ayuda</h2><p>'+(V.drv?'Se prepara un mensaje para el responsable de «'+esc(V.nom)+'», que usted envía por SMS o WhatsApp.':'Le llega al responsable de «'+esc(V.nom)+'». También puede enviarlo por SMS o WhatsApp.')+'</p>'
    +'<button type="button" class="el" data-m="pel">Alguien está en peligro<small>Herida, quemadura, mordedura de serpiente, atrapados, perdidos…</small></button>'
    +'<button type="button" class="el ap" data-m="apo">Necesito apoyo<small>Almuerzo, agua, radio, combustible, herramientas, transporte, relevo…</small></button>'
    +'<p class="av"><b>'+NO911+'</b> Si alguien está en peligro, llame al 9-1-1. Si no tiene buena señal, puede pedirle al responsable que llame.</p>'
    +'<a class="b r" href="tel:911">Llamar al 9-1-1</a><button type="button" class="b" data-a="x">Cerrar</button>');
  dlg.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.m){abre(b.dataset.m)}else dlg.close()};
}
function abre(m){if(F&&F.m!==m)F=Object.assign(F,{m,tipo:m==='apo'?'apoyo':'',rec:[],n9:false});formulario(m)}
function formulario(m){
  const y=yo();F=F||{m:m||'pel',tipo:m==='apo'?'apoyo':'',cant:1,don:'aqui',rec:[],n9:false,txt:'',nom:y.nom,tel:y.tel};F.y=y;const A=F.m==='apo';
  /* con cuenta, el perfil se pide a la nube por si nunca se había guardado en este teléfono */
  const u=B()&&B().usuario&&B().usuario();if(u&&!u.anonimo&&!y.nom&&B().perfil)B().perfil(u.uid).then(p=>{if(p&&p.nom&&F&&q('#en')&&!q('#en').value){pon('tkabi-perfil:'+u.uid,p);F.y=yo();q('#en').value=p.nom;if(p.tel)q('#et').value=p.tel;nota()}}).catch(()=>0);
  const chips=(l,a,on)=>'<div class="g">'+l.map(x=>'<button type="button" data-'+a+'="'+esc(x[0])+'" aria-pressed="'+on(x[0])+'">'+esc(x[1])+'</button>').join('')+'</div>';
  const voz=NAT&&NAT.dictar||window.SpeechRecognition||window.webkitSpeechRecognition;
  ventana('<h2'+(A?' class="ap">'+AYU+'Necesito apoyo':'>'+ICO+'Alguien está en peligro')+'</h2><p>'+(V.drv?'Se prepara un mensaje para el responsable de «'+esc(V.nom)+'». Usted lo envía por SMS o WhatsApp.':'Lo recibe el responsable de «'+esc(V.nom)+'» cuando tiene el mapa abierto o el modo guardia activado.')+'</p>'
    +(A?'<p class="h">¿Qué necesita?</p>'+chips(APOYO.map(x=>[x,x]),'r',k=>F.rec.includes(k)):'<p class="av">'+NO911+' Llame usted o pídale al responsable que llame.</p><a class="b r" href="tel:911" style="margin-top:0">Llamar al 9-1-1</a><button type="button" class="b t" data-n="9" aria-pressed="'+F.n9+'"><i aria-hidden="true"></i><span>Pedir al responsable que llame al 9-1-1<br><span style="font-weight:500;font-size:13.5px">Por si aquí no hay buena señal</span></span></button>'
    +'<p class="h">¿Qué pasó?</p>'+chips(TIPOS,'t',k=>k===F.tipo))
    +'<p class="h">'+(A?'¿Para cuántas personas?':'¿Cuántas personas necesitan ayuda?')+'</p>'+chips([[1,'1'],[2,'2'],[3,'3'],[4,'4 o más'],[0,'No sé']],'c',k=>k===F.cant)
    +'<p class="h">¿Dónde?</p>'+chips([['aqui','Donde estoy'],['punto','Otro punto']],'d',k=>k===F.don)+'<p class="m" id="el" role="status" style="margin:7px 0 0"></p>'
    +'<label class="h" for="ex" style="display:block">Detalle</label><textarea id="ex" maxlength="500" placeholder="'+(A?'Cantidad, para qué hora u otra cosa que necesite':'Qué pasó y cómo está la persona')+'">'+esc(F.txt)+'</textarea>'+(voz?'<button type="button" class="b" data-a="voz">Dictar con la voz</button>':'<p class="m" style="margin:6px 0 0">Para dictar, use el micrófono de su teclado.</p>')
    +(A?'':'<p class="h">¿Qué necesitan?</p>'+chips(RECS.map(x=>[x,x]),'r',k=>F.rec.includes(k)))
    +'<div class="dos" style="margin-top:14px"><label><span class="h" style="display:block;margin-top:0">Su nombre</span><input id="en" maxlength="100" autocomplete="name" value="'+esc(F.nom)+'"></label><label><span class="h" style="display:block;margin-top:0">Su teléfono</span><input id="et" type="tel" maxlength="20" autocomplete="tel" value="'+esc(F.tel)+'"></label></div><p class="m" id="eq" style="margin:7px 0 0"></p>'
    +'<p class="er" role="alert"></p>'+(V.drv?'<div class="dos bs"><button type="button" class="b '+(A?'a':'r')+'" data-a="sms">Enviar por SMS</button><button type="button" class="b" data-a="wa">WhatsApp</button></div>'+(V.tel?'':'<p class="m" style="margin:8px 0 0">El responsable no dejó un número. Elija usted a quién enviarlo.</p>'):'<button type="button" class="b '+(A?'a':'r')+'" data-a="env">Enviar al responsable</button><p class="m" style="margin:12px 0 0">O envíelo usted'+(V.tel?' a su número':'')+':</p><div class="dos bs" style="margin-top:6px"><button type="button" class="b" data-a="sms">SMS</button><button type="button" class="b" data-a="wa">WhatsApp</button></div>')
    +'<button type="button" class="b" data-a="atr">Volver a las opciones</button><button type="button" class="b" data-a="x">Cerrar</button>');if(A)dlg.className='ap';
  nota();pintaLugar();buscarGPS();
  dlg.oninput=()=>{lee_();q('.er').textContent=''};dlg.onclose=()=>{if(!F||!F.toca)dejaGPS()};
  dlg.onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;lee_();q('.er').textContent='';
    const una=(a,v)=>[...dlg.querySelectorAll('[data-'+a+']')].forEach(z=>z.setAttribute('aria-pressed',z===b));
    if('t'in d){F.tipo=d.t;una('t')}else if('c'in d){F.cant=+d.c;una('c')}
    else if('n'in d){F.n9=!F.n9;b.setAttribute('aria-pressed',F.n9)}
    else if('r'in d){const i=F.rec.indexOf(d.r);i<0?F.rec.push(d.r):F.rec.splice(i,1);b.setAttribute('aria-pressed',i<0)}
    else if(d.d==='aqui'){F.don='aqui';pintaLugar()}else if(d.d==='punto')tocarMapa();
    else if(d.a==='atr'){dejaGPS();inicio()}else if(d.a==='x'){dlg.close()}else if(d.a==='voz')dictar(b);
    else if(d.a==='env')enviar();else if(d.a==='sms'||d.a==='wa'){const o=armar();if(!o)return;const l=enlaces(o,V.nom,V.tel);if(d.a==='wa')window.open(l.wa,'_blank','noopener');else location.href=l.sms}};
}
function nota(){const y=F.y,e=q('#eq');if(e)e.textContent=V.drv?'':'Solo el responsable del mapa verá estos datos'+(y.ecn&&F.m!=='apo'?' y, desde que la envíe, su contacto de emergencia: '+y.ecn+(y.ecr?' ('+y.ecr+')':'')+'.':'.')}
function lee_(){if(q('#ex')){F.txt=q('#ex').value;F.nom=q('#en').value;F.tel=q('#et').value}}
function tocarMapa(){
  const c=map.getContainer();F.toca=1;dlg.close();const av=document.createElement('div');av.id='tkes';av.style.background=F.m==='apo'?'#1d5c86':'#c21f1f';av.innerHTML='Toque en el mapa el lugar. <button type="button" style="min-height:44px;margin-left:8px;padding:0 14px;border:0;border-radius:10px;font:700 14px system-ui">Cancelar</button>';document.body.appendChild(av);c.style.cursor='crosshair';
  const ya=()=>{c.removeEventListener('click',t,true);c.style.cursor='';av.remove();F.toca=0;formulario()};
  const t=e=>{e.stopPropagation();e.preventDefault();const l=map.mouseEventToLatLng(e);F.pto=[l.lat,l.lng];F.don='punto';ya()};
  av.querySelector('button').onclick=ya;c.addEventListener('click',t,true);
}
function dictar(b){
  const pone=s=>{if(!F||!q('#ex'))return;const t=q('#ex');t.value=limpio((t.value?t.value+' ':'')+s,500);lee_()},mal=t=>{if(dlg&&q('.er'))q('.er').textContent=t},NO='No se pudo dictar. Escriba el detalle o use el micrófono del teclado.';
  if(NAT&&NAT.dictar){NAT.dictar().then(r=>{if(r&&r.texto)pone(r.texto)}).catch(e=>mal((e&&e.message)||NO));return}
  const R=window.SpeechRecognition||window.webkitSpeechRecognition,r=new R();r.lang='es-CR';r.onresult=e=>pone(e.results[0][0].transcript);r.onerror=e=>{if(e.error!=='no-speech'&&e.error!=='aborted')mal(NO)};r.onend=()=>{b.textContent='Dictar con la voz';b.disabled=false};b.textContent='Escuchando… hable ahora';b.disabled=true;try{r.start()}catch(e){r.onend();mal(NO)}
}
function armar(){
  lee_();const er=(t,s)=>{const e=q('.er');e.textContent=t;(s&&q(s)||e).scrollIntoView({block:'center'});return null};
  const A=F.m==='apo';if(!F.tipo)return er('Toque qué pasó.');
  const txt=limpio(F.txt,500);if(A&&!F.rec.length&&txt.length<3)return er('Toque qué necesita o escríbalo en el detalle.');if(F.tipo==='otra'&&txt.length<3)return er('Escriba qué pasó en el detalle.');
  const nom=limpio(F.nom,100);if(!reN.test(nom))return er('Escriba su nombre, para que sepan quién pide ayuda.');
  const tel=telf(F.tel);if(F.tel.trim()&&!tel)return er('Revise su teléfono: 8 números, o con el código del país (+506…). También puede dejarlo vacío.');
  if(!F.y.nom||!(B()&&B().usuario()&&!B().usuario().anonimo))pon(YO,{nom,tel});
  const o={tipo:F.tipo,cant:F.cant,txt,rec:(F.n9&&!A?[L911]:[]).concat(F.rec).join(', '),nom,tel,tl:Date.now(),don:F.don};
  const l=F.don==='punto'?F.pto.concat(0):F.gps;if(l){o.lat=+l[0].toFixed(6);o.lng=+l[1].toFixed(6);o.ac=l[2]}else o.don='sin';
  ['ecn','ecr','ecc','ecm'].forEach(k=>{o[k]=A?'':F.y[k]||''});return o;
}
function enviar(){
  const o=armar();if(!o)return;if(X&&!X.id&&!fin(X)&&X.nat)NAT.emerQuitar().catch(()=>0);X={pid:V.pid,tok:V.tok,nomP:V.nom,o,est:'pend',n:lee('tkabi-emer-n',0)%20+1};guarda();F=null;dejaGPS();vibra(80);pintaB();estado();empuja();
}
/* guarda la emergencia en la nube; si no hay señal, se intenta cada 15 segundos */
async function subir(x){
  await cargarSDK();
  if(!B().usuario()){if(!window.TKN)throw{code:'red'};await TKN.visorEntrar(x.pid,x.tok)}
  const u=B().usuario();if(!u)throw{code:'red'};
  for(let i=0;i<20;i++){
    const id=u.uid+'_'+x.n,ruta='proyectos/'+x.pid+'/emerg/'+id,o=Object.assign({},x.o,{est:'nueva',can:false});
    try{await rest('POST',':commit',{writes:[{update:{name:NOM+ruta,fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateTransforms:[{fieldPath:'t',setToServerValue:'REQUEST_TIME'}]}]});x.id=id;return}
    catch(e){
      if(e.code!=='no')throw e;
      /* rechazada: ¿ya había llegado (se perdió la respuesta), o ese número está ocupado por otra emergencia suya? */
      const d=await rest('GET','/'+ruta).then(deD).catch(z=>{if(z.code==='nada')return null;throw z.code==='no'?e:z});
      if(d&&d.tl===x.o.tl){x.id=id;return}if(!d)throw e;x.n=x.n%20+1;
    }
  }
  throw{code:'no'};
}
/* en la app de Android, el teléfono sigue intentando aunque se cierre el mapa; los dos envíos usan el mismo número y no se duplican */
async function encolar(x){
  if(!COLN||x.nat||x.id||x.can)return;await cargarSDK();const u=B().usuario();if(!u||!B().refresco)return;
  const id=u.uid+'_'+x.n,o=Object.assign({},x.o,{est:'nueva',can:false});
  await NAT.emerEncolar({pid:x.pid,eid:id,tl:String(x.o.tl),refresco:B().refresco(),llave:TKUBI._r.LLAVE,cuerpo:JSON.stringify({writes:[{update:{name:NOM+'proyectos/'+x.pid+'/emerg/@EID@',fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateTransforms:[{fieldPath:'t',setToServerValue:'REQUEST_TIME'}]}]})});
  x.nat=1;if(X===x)guarda();if(x.can)NAT.emerQuitar().catch(()=>0);
}
async function delTelefono(x){
  if(!x.nat||x.id)return;const r=await NAT.emerEstado().catch(()=>null);
  if(r&&r.enviada&&r.tl===String(x.o.tl)&&!x.id){x.id=r.eid;x.n=+r.eid.split('_').pop();x.est='nueva';x.te=Date.now();delete x.no;pon('tkabi-emer-n',x.n)}
}
async function empuja(){
  const x=X;if(!x||oc||fin(x))return;oc=true;const a=x.est;
  try{
    await encolar(x).catch(()=>0);await delTelefono(x);if(x.can){oc=false;return}
    if(!x.id){await subir(x);x.est='nueva';x.te=Date.now();delete x.no;pon('tkabi-emer-n',x.n);vibra([120,80,120])}
    else if(x.falta){await cambiar(x,x.falta);delete x.falta}
    if(x.id&&!document.hidden&&(!x.rev||Date.now()-x.rev>(Date.now()-x.te<72e5?Math.min(20000,CADA):60000))){
      const d=await rest('GET','/proyectos/'+x.pid+'/emerg/'+x.id).then(deD).catch(e=>{if(e.code==='nada')return{est:'cerrada'};throw e});
      x.rev=Date.now();x.est=d.est||x.est;if(d.can)x.can=true;if(d.tv)x.tv=d.tv;const r=limpio(d.resp,200);if(r&&r!==x.resp){x.resp=r;vibra([200,100,200])}
      if(a==='nueva'&&x.est==='vista')vibra([200,100,200]);
    }
  }catch(e){if(!x.id)x.no=e&&e.code==='no'?'no':'red'}
  oc=false;if(X===x){guarda();pintaB();if(dlg&&dlg.open&&q('#ee'))estado(true)}
}
const cambiar=(x,o)=>rest('POST',':commit',{writes:[{update:{name:NOM+'proyectos/'+x.pid+'/emerg/'+x.id,fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateMask:{fieldPaths:Object.keys(o)},updateTransforms:[{fieldPath:'tu',setToServerValue:'REQUEST_TIME'}]}]});
function estado(solo){
  const x=X;if(!x)return;const A=apo(x.o),s=x.can?[A?'ap':'','Cancelada',(A?'Usted canceló la solicitud':'Usted avisó que fue una falsa alarma')+(x.falta?'. El aviso se enviará cuando haya señal.':'.')]
    :x.est==='cerrada'?["bien",A?'Solicitud cerrada':'Emergencia cerrada','El responsable la dio por atendida. '+(A?'Si todavía lo necesita, envíe otra.':'Si todavía necesita ayuda, envíe otra o llame al 9-1-1.')]
    :x.est==='vista'?["bien",'Vista por el responsable','El responsable la vio'+(x.tv?' a las '+hora(x.tv):'')+'. Siga atento a la radio y al teléfono.']
    :x.est==='nueva'?[A?'ap':'','Enviada, todavía sin ver','Se envió a las '+hora(x.te)+'. El responsable la ve cuando tiene el mapa abierto o el modo guardia activado. Si no responde pronto, use también '+(A?'la radio o el SMS.':'la radio, el SMS o el 9-1-1.')]
    :x.no==='no'?['p','SIN ENVIAR','La nube no la aceptó. Puede que el responsable haya retirado el acceso a este mapa. '+(A?'Use la radio o el SMS.':'Pida ayuda por SMS, por radio o al 9-1-1.')]
    :x.no?['p','SIN ENVIAR','No hay internet. '+(x.nat?'Se seguirá intentando aunque cierre el mapa o bloquee el teléfono.':'Se seguirá intentando mientras este mapa esté abierto.')+' Un SMS puede salir aunque no haya internet, si hay señal de celular.']:['p','Enviando…','Espere un momento.'];
  const h='<h2 id="ee" class="'+s[0]+'">'+(A?AYU:ICO)+esc(s[1])+'</h2><p role="status">'+esc(s[2])+'</p>'+(x.resp&&!x.can?'<p><b>Mensaje del responsable:</b> '+esc(x.resp)+'</p>':'')
    +'<dl>'+(A?'':'<div><dt>Qué pasó</dt><dd>'+esc(nomT(x.o.tipo))+'</dd></div>')+(x.o.rec?'<div><dt>'+(A?'Necesita':'Necesitan')+'</dt><dd>'+esc(x.o.rec)+'</dd></div>':'')+'<div><dt>Personas</dt><dd>'+personas(x.o.cant)+'</dd></div><div><dt>Lugar</dt><dd>'+(x.o.lat!=null?x.o.lat.toFixed(5)+', '+x.o.lng.toFixed(5):'Sin ubicación')+'</dd></div></dl>'
    +(fin(x)?'<button type="button" class="b r" data-a="otra">Pedir ayuda de nuevo</button>':(A?'<button type="button" class="b r" data-a="pel">Alguien está en peligro</button>':'')+ayudaDirecta(x.o,!x.id&&!A)+(x.id?'<button type="button" class="b" data-a="ub">Enviar mi ubicación actual</button>':'')+'<button type="button" class="b" data-a="can">'+(A?'Cancelar la solicitud':'Fue una falsa alarma')+'</button>')
    +'<p class="er" role="alert"></p><button type="button" class="b" data-a="x">Volver al mapa</button>';
  if(solo&&dlg.dataset.h===h)return;const y=dlg&&dlg.open?dlg.scrollTop:0;ventana(h);dlg.dataset.h=h;if(solo)dlg.scrollTop=y;
  dlg.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;
    if(a==='x')dlg.close();else if(a==='otra'){X=null;guarda();pintaB();inicio()}
    /* con una solicitud de apoyo abierta siempre se puede avisar de un peligro; la de apoyo queda con el responsable */
    else if(a==='pel'){F=null;formulario('pel')}
    else if(a==='can'){if(!confirm(A?'¿Cancelar la solicitud de apoyo?':'¿Avisar que fue una falsa alarma?'))return;x.can=true;await delTelefono(x);if(x.nat)NAT.emerQuitar().catch(()=>0);if(x.id)x.falta={can:true};else if(x.no!=='no')quizas(x);guarda();pintaB();estado();if(x.id)cambiar(x,{can:true}).then(()=>{delete x.falta;guarda();estado()}).catch(()=>reint(x))}
    else if(a==='ub'){b.disabled=true;b.textContent='Buscando GPS…';navigator.geolocation.getCurrentPosition(async p=>{const c=p.coords,n={lat:+c.latitude.toFixed(6),lng:+c.longitude.toFixed(6),ac:Math.round(c.accuracy),don:'aqui'};
      try{await cambiar(x,n);Object.assign(x.o,n);guarda();estado();q('.er').textContent='';q('p').textContent='Se envió su ubicación actual.'}catch(z){estado();q('.er').textContent='No se pudo enviar la ubicación. Intente de nuevo o use el SMS.'}},()=>{estado();q('.er').textContent='No se obtuvo la ubicación.'},{enableHighAccuracy:true,timeout:25000,maximumAge:5000})}
  };
}
/* la cancelación también se reintenta: el responsable no debe quedar creyendo que sigue activa */
function reint(x){const t=setInterval(()=>{if(X!==x||!x.falta){clearInterval(t);return}cambiar(x,x.falta).then(()=>{delete x.falta;guarda();clearInterval(t)}).catch(()=>0)},15000)}

/* se canceló sin confirmación de envío: por si había llegado y solo se perdió la respuesta, se comprueba y se cancela allá */
function quizas(x){let v=0;const t=setInterval(async()=>{try{await cargarSDK();const u=B().usuario();if(!u)return;const id=u.uid+'_'+x.n,d=await rest('GET','/proyectos/'+x.pid+'/emerg/'+id).then(deD).catch(e=>{if(e.code==='nada'||e.code==='no')return null;throw e});if(!d&&++v<3)return;clearInterval(t);if(d&&d.tl===x.o.tl){x.id=id;await cambiar(x,{can:true}).catch(()=>{x.falta={can:true};reint(x)})}}catch(e){}},8000)}

/* ================= responsable del mapa ================= */
let R=null,ctx=null;
function mando(o){
  R={pid:o.pid,map:o.map,l:[],g:L.layerGroup().addTo(o.map),vis:new Set(),bien:Date.now(),t0:document.title};estilo();
  if(!o.map.getPane('eme'))o.map.createPane('eme').style.zIndex=645;
  R.b=document.createElement('button');R.b.type='button';R.b.id='tkea';R.b.hidden=true;R.b.onclick=()=>lista();document.body.appendChild(R.b);
  R.s=document.createElement('div');R.s.id='tkes';R.s.hidden=true;R.s.setAttribute('role','status');document.body.appendChild(R.s);
  /* los navegadores solo dejan sonar después de que la persona toca la pantalla */
  const ab=()=>{try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch(e){}};['pointerdown','keydown'].forEach(k=>addEventListener(k,ab,{capture:true,passive:true}));
  setInterval(revisar,CADA);setInterval(alarma,4000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisar()});addEventListener('online',revisar);revisar();
  if(GUA){luz();setInterval(()=>{if(!document.hidden)luz()},20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)luz()})}
}
/* el mapa se ilumina mientras este teléfono está de guardia por él; ámbar si lleva más de 3 minutos sin poder revisar */
async function luz(e){
  if(!R||!GUA)return;if(!e){try{e=await NAT.guardiaEstado()}catch(x){return}}
  const on=String(e.pids||'').split(',').includes(R.pid);R.gua=on;document.body.classList.toggle('congua',on);
  let b=document.getElementById('tkgb'),l=document.getElementById('tkgl');if(!on){if(b)b.remove();if(l)l.remove();R.gd=0;return}
  if(!b){b=document.createElement('button');b.type='button';b.id='tkgb';b.onclick=()=>guardia();document.body.appendChild(b);l=document.createElement('div');l.id='tkgl';document.body.appendChild(l);R.gd=Date.now()}
  const sin=Date.now()-Math.max(e.ult||0,R.gd)>180000;b.className=l.className=sin?'sin':'';
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.600 3 8 7 10 4-2 7-5.400 7-10V6z"/><path d="M9 12l2.200 2.200L15.200 10"/></svg><span>'+(sin?'Guardia sin señal':'De guardia')+'</span>';b.setAttribute('aria-label',(sin?'Modo guardia sin conexión':'Modo guardia activado')+'. Toque para verlo o desactivarlo');
}
const compartido=()=>{try{const a=TKP.act();return!!TKP.comp(a.id)}catch(e){return false}};
async function revisar(){
  if(R.oc)return;R.oc=true;
  try{
    await cargarSDK();if(!B().usuario())throw{code:'sesion'};
    const f=await rest('POST','/proyectos/'+R.pid+':runQuery',{structuredQuery:{from:[{collectionId:'emerg'}],limit:60}});
    const l=f.filter(x=>x.document).map(x=>deD(x.document));R.bien=Date.now();R.no=false;
    /* a las 24 horas de cerrada o cancelada se borra de la nube */
    for(const x of l)if((x.est==='cerrada'||x.can)&&Date.now()-Math.max(x.tc||0,x.tu||0,x.t||0)>DIA)rest('DELETE','/proyectos/'+R.pid+'/emerg/'+x.id).catch(()=>0);
    const act=l.filter(x=>x.est!=='cerrada').sort((a,b)=>apo(a)-apo(b)||(a.est==='vista'?1:0)-(b.est==='vista'?1:0)||b.t-a.t);
    const nuevas=act.filter(x=>!R.vis.has(x.id+(x.can?'c':'')));nuevas.forEach(x=>R.vis.add(x.id+(x.can?'c':'')));
    const antes=JSON.stringify(R.l);R.l=act;pintaR();if(nuevas.some(x=>!apo(x)&&(x.est==='nueva'||x.can))){lista();alarma()}else if(nuevas.some(x=>apo(x)&&x.est==='nueva'&&!x.can)){const x=nuevas.find(x=>apo(x)&&x.est==='nueva'&&!x.can);suave();toast(x.nom+' pide apoyo'+(x.rec?': '+x.rec:'')+'. Toque «Apoyo» para verlo.',7000);if(dlg&&dlg.open&&q('.una'))lista()}else if(antes!==JSON.stringify(act)&&dlg&&dlg.open&&q('.una')&&!(document.activeElement&&document.activeElement.tagName==='INPUT'))lista();
  }catch(e){if(e&&e.code==='no')R.no=true}
  R.oc=false;aviso();
}
/* si el mapa está compartido y se pierde la conexión, el responsable debe saber que no está recibiendo */
function aviso(){
  const m=Date.now()-R.bien,v=compartido()&&(R.no||m>150000)&&!R.l.length;R.s.hidden=!v;
  if(v)R.s.textContent=R.no?'Los avisos de «Pedir ayuda» de este mapa no se están recibiendo: la nube no lo permite. Entre con la cuenta dueña del proyecto o avise al administrador de Tkabi.':'Sin conexión: desde hace '+Math.round(m/60000)+' min no se están recibiendo los avisos de «Pedir ayuda» de este mapa.';
}
const pend=()=>R.l.filter(x=>!apo(x)&&x.est==='nueva'&&!x.can);
/* una solicitud de apoyo avisa una sola vez y bajito: la alarma se guarda para cuando hay alguien en peligro */
function suave(){vibra([120,90,120]);if(!ctx||ctx.state!=='running')return;const t=ctx.currentTime;[660,880].forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,t+i*.22);g.gain.exponentialRampToValueAtTime(.22,t+i*.22+.03);g.gain.exponentialRampToValueAtTime(.0001,t+i*.22+.3);o.connect(g).connect(ctx.destination);o.start(t+i*.22);o.stop(t+i*.22+.32)})}
function alarma(){
  const n=pend().length;document.title=n&&Math.floor(Date.now()/4000)%2?'¡EMERGENCIA!':R.t0;if(!n)return;vibra([400,150,400,150,400]);
  if(!ctx||ctx.state!=='running')return;const t=ctx.currentTime;
  for(let i=0;i<4;i++){const o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.value=i%2?880:1320;g.gain.setValueAtTime(.0001,t+i*.32);g.gain.exponentialRampToValueAtTime(.35,t+i*.32+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.32+.3);o.connect(g).connect(ctx.destination);o.start(t+i*.32);o.stop(t+i*.32+.31)}
}
const punto=x=>isFinite(x.lat)&&isFinite(x.lng)&&x.lat!=null&&Math.abs(x.lat)<=90&&Math.abs(x.lng)<=180;
function pintaR(){
  const n=pend().length,k=R.l.filter(x=>!x.can&&!apo(x)).length,p=R.l.filter(x=>!x.can&&apo(x)),s=p.filter(x=>x.est==='nueva').length,ta=p.length?'Apoyo: '+(s?s+(s>1?' nuevas':' nueva'):p.length+' en proceso'):'';R.b.hidden=!k&&!p.length;R.b.className=n?'al':k?'':'ap';R.b.innerHTML=(k?ICO:AYU)+'<span>'+(k?(n?(n>1?n+' emergencias':'Emergencia'):k>1?k+' emergencias en atención':'Emergencia en atención')+(ta?'<small style="display:block;font-weight:500;font-size:12.5px">'+ta+'</small>':''):ta)+'</span>';
  R.g.clearLayers();R.l.filter(x=>punto(x)&&!x.can).forEach(x=>L.marker([x.lat,x.lng],{pane:'eme',icon:L.divIcon({className:'',iconSize:[0,0],html:'<div class="tkep'+(apo(x)?' ap':x.est==='vista'?' vi':'')+'"><i>'+(apo(x)?AYU:ICO)+'</i><span>'+esc(nomT(x.tipo))+'</span></div>'})}).on('click',()=>lista()).addTo(R.g));
}
function lista(){
  if(!R.l.length){if(dlg&&dlg.open&&q('.una'))dlg.close();return}
  const tel=t=>reT.test(t||'')?'<a href="tel:'+t+'">'+t+'</a>':'';
  ventana(R.l.map(x=>{const A=apo(x),f=(a,b)=>b?'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>':'',I=' data-i="'+esc(x.id)+'"';
    if(x.can&&A)return'<section class="una ap"'+I+'><h2 class="bien">'+AYU+'Solicitud cancelada</h2><p>'+esc(x.nom)+' ya no necesita el apoyo'+(x.rec?' ('+esc(x.rec.toLowerCase())+')':'')+'.</p><button type="button" class="b k" data-a="cer">Entendido</button></section>';
    if(x.can)return'<section class="una"'+I+'><h2 class="bien">'+ICO+'Falsa alarma</h2><p>'+esc(x.nom)+' canceló su emergencia ('+esc(nomT(x.tipo).toLowerCase())+'). Si tiene dudas, confírmelo por radio o teléfono'+(tel(x.tel)?': '+tel(x.tel):'')+'.</p><button type="button" class="b k" data-a="cer">Entendido</button></section>';
    return'<section class="una'+(A?' ap':'')+'"'+I+'><h2'+(A?' class="ap"':x.est==='vista'?' class="p"':'')+'>'+(A?AYU+'Piden apoyo':ICO+esc(nomT(x.tipo)))+'</h2><p>'+esc(x.nom)+', '+hace(x.t)+' ('+hora(x.t)+')'+(x.t-x.tl>120000?'. '+(A?'Lo pidió':'Ocurrió')+' a las '+hora(x.tl)+'; llegó tarde por falta de señal':'')+'.</p>'+(x.txt?'<p style="font-size:17px"><b>'+esc(x.txt)+'</b></p>':'')
     +(pide911(x)?'<div class="p9"><b>Pide que usted llame al 9-1-1</b>Puede que allá no haya buena señal. Al llamar, tenga a mano el lugar y el detalle.<a class="b r" href="tel:911">Llamar al 9-1-1</a></div>':'')
     +'<dl>'+f('Personas',personas(x.cant))+f(A?'Necesita':'Necesitan',esc(otros(x)))+f('Lugar',punto(x)?(+x.lat).toFixed(6)+', '+(+x.lng).toFixed(6)+(x.don==='punto'?'<br>(punto marcado en el mapa)':'<br>(±'+Math.round(x.ac||0)+' m)'):'Sin ubicación')+f('Teléfono',tel(x.tel))+f('Contacto de emergencia',x.ecn?esc(x.ecn)+(x.ecr?', '+esc(x.ecr):'')+(tel(x.ecc)?'<br>'+tel(x.ecc):'')+(x.ecm?'<br>'+esc(x.ecm):''):'')+'</dl>'
     +(x.est==='nueva'?'<button type="button" class="b '+(A?'a':'r')+'" autofocus data-a="rec">'+(A?'Recibido':'Recibido, estoy atendiendo')+'</button>':'<p class="m" style="margin:10px 0 0">Recibida'+(x.tv?' a las '+hora(x.tv):'')+'. '+esc(x.nom.split(' ')[0])+' ve que usted ya la vio.</p>')
     +(A?'':'<button type="button" class="b" data-a="y9">Avisarle que ya llamé al 9-1-1</button>')
     +(punto(x)?'<button type="button" class="b" data-a="ver">Ver en el mapa</button>':'')
     +'<div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:9px"><input maxlength="200" aria-label="Mensaje para '+esc(x.nom)+'" placeholder="Mensaje para '+esc(x.nom.split(' ')[0])+'" value="'+esc(x.resp||'')+'"><button type="button" class="b" style="margin:0;width:auto" data-a="msg">Enviar</button></div>'
     +'<button type="button" class="b" data-a="cop">Copiar los datos</button>'+(x.est==='vista'?'<button type="button" class="b" data-a="cer">'+(A?'Cerrar la solicitud':'Cerrar la emergencia')+'</button>':'')+'</section>'}).join('')
    +'<p class="er" role="alert"></p>'+(R.l.some(x=>!apo(x)&&!x.can)?'<p class="av" style="margin-top:18px">'+NO911+' Si el caso lo amerita, llame usted al 9-1-1.</p><a class="b r" href="tel:911" style="margin-top:0">Llamar al 9-1-1</a>':'')+'<button type="button" class="b" data-a="x">Volver al mapa</button>');
  dlg.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;if(a==='x'){dlg.close();return}const s=b.closest('.una'),x=R.l.find(z=>z.id===s.dataset.i);if(!x)return;
    const pone=async(o,t)=>{b.disabled=true;try{await rest('POST',':commit',{writes:[{update:{name:NOM+'proyectos/'+R.pid+'/emerg/'+x.id,fields:Object.fromEntries(Object.keys(o).map(k=>[k,aV(o[k])]))},updateMask:{fieldPaths:Object.keys(o)},updateTransforms:[{fieldPath:t,setToServerValue:'REQUEST_TIME'}]}]});Object.assign(x,o);x[t]=Date.now();if(GUA)NAT.guardiaOrden({orden:'revisar'}).catch(()=>0);return true}catch(z){b.disabled=false;q('.er').textContent=z.message||'No se pudo enviar.';q('.er').scrollIntoView({block:'center'});return false}};
    if(a==='rec'){if(await pone({est:'vista'},'tv')){pintaR();lista()}}
    else if(a==='msg'){const t=limpio(s.querySelector('input').value,200);if(!t)return;if(await pone(x.est==='nueva'?{resp:t,est:'vista'}:{resp:t},x.est==='nueva'?'tv':'tr')){pintaR();lista();toast('Mensaje enviado',2500)}}
    else if(a==='y9'){if(!confirm('¿Ya llamó al 9-1-1?\n\nSe le avisará a '+x.nom+'.'))return;const t='Ya llamé al 9-1-1 a las '+hora(Date.now())+'.';if(await pone(x.est==='nueva'?{resp:t,est:'vista'}:{resp:t},x.est==='nueva'?'tv':'tr')){pintaR();lista();toast('Se le avisó',2500)}}
    else if(a==='ver'){dlg.close();R.map.setView([x.lat,x.lng],Math.max(R.map.getZoom(),16))}
    else if(a==='cop'){const t=texto(x,TKP.act().nom||'');(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Datos copiados',2500)).catch(()=>prompt('Copie los datos:',t))}
    else if(a==='cer'){if(!x.can&&!confirm(apo(x)?'¿Cerrar esta solicitud de apoyo?\n\nLos datos se borran de la nube 24 horas después.':'¿Cerrar esta emergencia?\n\nHágalo solo cuando la persona esté a salvo. Los datos se borran de la nube 24 horas después.'))return;if(await pone({est:'cerrada'},'tc')){R.l=R.l.filter(z=>z!==x);pintaR();R.l.length?lista():dlg.close()}}
  };
}
/* modo guardia (solo en la app de Android): el teléfono del dueño revisa cada minuto, también bloqueado, y suena como alarma */
const rato=t=>t&&Date.now()-t<864e5?(Date.now()-t<9e4?'hace un momento':'hace '+Math.round((Date.now()-t)/6e4)+' min'):'todavía no';
const AV={app:'Las notificaciones de Tkabi App están apagadas en este teléfono.',canal:'Los avisos de «Emergencias» están en silencio o apagados en este teléfono.',molestar:'Este teléfono está en «No molestar». Puede que la emergencia no suene.'};
async function guardia(aviso){
  if(!R||!GUA)return;estilo();let e;try{e=await NAT.guardiaEstado()}catch(x){e={pids:''}}
  const on=String(e.pids||'').split(',').includes(R.pid);luz(e);
  ventana('<h2 class="'+(on?'bien':'')+'" id="tkgt">'+ICO+'Modo guardia'+(on?' activado':'')+'</h2><p>'+(on?'Este teléfono revisa cada minuto si alguien pidió ayuda en este mapa. Última revisión: <b>'+rato(e.ult)+'</b>.':'Este teléfono revisará cada minuto si alguien pidió ayuda en este mapa, aunque esté bloqueado o use otra app. Si alguien está en peligro, suena como alarma hasta que usted toque «Recibido» o la silencie. Si piden apoyo (almuerzo, agua, radio), llega un aviso normal.')+'</p>'
    +'<p class="av">'+NO911+' Si el caso lo amerita, llame usted al 9-1-1.</p>'
    +'<p class="m">Necesita señal de internet y gasta algo más de batería. Se apaga a las 24 horas, y también si apaga o reinicia el teléfono. No reemplaza la radio.</p>'
    +(AV[e.avisos]?'<p class="er" style="margin:0 0 10px">'+AV[e.avisos]+'</p>':'')
    +(e.optimizada?'<p class="m"><b>Recomendado:</b> en los ajustes de la app, ponga la batería en «Sin restricciones». Así Android no lo detiene.</p><button type="button" class="b" data-a="aj">Abrir ajustes</button>':'')
    +'<p class="er" role="alert">'+esc(aviso||'')+'</p><button type="button" class="b" data-a="pr">Probar la alarma (5 segundos)</button>'+(NAT.ajustesAvisos?'<p class="m" id="tkpr" hidden style="margin:8px 0 0">Debe sonar y debe aparecer «Prueba de emergencia» arriba, en las notificaciones. Si no aparece, toque «Notificaciones del teléfono» y permita sonido, avisos emergentes y pantalla de bloqueo.</p><button type="button" class="b" data-a="no">Notificaciones del teléfono</button>':'')+'<button type="button" class="b '+(on?'':'k')+'" data-a="'+(on?'off':'on')+'">'+(on?'Desactivar':'Activar modo guardia')+'</button><button type="button" class="b" data-a="x">Volver al mapa</button>');
  dlg.onclick=async z=>{const b=z.target.closest('button');if(!b)return;const a=b.dataset.a;
    if(a==='x')dlg.close();else if(a==='aj')NAT.ajustes();
    else if(a==='no')NAT.ajustesAvisos();
    else if(a==='pr'){if(q('#tkpr'))q('#tkpr').hidden=false;NAT.guardiaOrden({orden:'prueba'}).catch(x=>{q('[role=alert]').textContent=x.message})}
    else if(a==='off'){b.disabled=true;await NAT.guardiaDetener({pid:R.pid}).catch(()=>0);guardia()}
    else if(a==='on'){b.disabled=true;b.textContent='Activando…';try{
      await cargarSDK();const u=B().usuario();if(!u||u.anonimo)throw new Error('Entre con la cuenta dueña del proyecto.');
      /* se comprueba antes de activarla: solo el dueño puede leer las emergencias */
      await rest('POST','/proyectos/'+R.pid+':runQuery',{structuredQuery:{from:[{collectionId:'emerg'}],limit:1}}).catch(x=>{throw new Error(x.code==='no'?'La nube no lo permite. Entre con la cuenta dueña del proyecto.':'No hay conexión. Actívelo cuando tenga señal.')});
      await NAT.guardiaIniciar({pid:R.pid,uid:u.uid,titulo:String(TKP.act().nom||'').slice(0,80),refresco:B().refresco(),llave:TKUBI._r.LLAVE});guardia()}catch(x){guardia(x.message)}}
  };
}
/* número del responsable: lo guarda en el proyecto de la nube, para que quien pide ayuda pueda escribirle por SMS */
const telefono=async(pid,t)=>{await cargarSDK();await rest('PATCH','/proyectos/'+pid+'?updateMask.fieldPaths=telr&currentDocument.exists=true',{fields:{telr:{stringValue:t||''}}})};
window.TKEMER={visor,mando,telefono,telf,guardia:()=>guardia(),hayGuardia:()=>GUA&&!!R,deGuardia:()=>!!(R&&R.gua),_:{texto,limpio,estado:()=>X,revisar:()=>revisar(),empuja}};
})();
