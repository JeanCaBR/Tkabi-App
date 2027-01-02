/* Copia la web de Tkabi (carpeta superior) a www/ y le aplica los ajustes que solo necesita la app de Android.
   La web original no se modifica. Si un ajuste ya no encuentra su texto, el proceso se detiene y avisa. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), APP = path.join(AQUI, '..'), WEB = path.join(APP, '..');
const WWW = path.join(APP, 'www'), DEST = path.join(WWW, 'Tkabi-App');
const FUERA = new Set(['android-app', 'firebase', 'diagnostico-mapas', 'README.md', 'node_modules', 'wrangler.jsonc', '_headers', 'pasar']);

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(DEST, { recursive: true });
for (const n of fs.readdirSync(WEB)) {
  if (n.startsWith('.') || FUERA.has(n)) continue;
  fs.cpSync(path.join(WEB, n), path.join(DEST, n), { recursive: true });
}
fs.mkdirSync(path.join(DEST, 'nativo'));
fs.copyFileSync(path.join(APP, 'nativo/tkabi-nativo.js'), path.join(DEST, 'nativo/tkabi-nativo.js'));
fs.copyFileSync(path.join(APP, 'node_modules/jsqr/dist/jsQR.js'), path.join(DEST, 'nativo/jsQR.js'));
fs.copyFileSync(path.join(APP, 'node_modules/jsqr/LICENSE'), path.join(DEST, 'licencias/jsQR-Apache-2.0.txt'));
fs.writeFileSync(path.join(WWW, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Tkabi App</title><script>location.replace("/Tkabi-App/index.html")</script>');

/* ajustes: [texto original, texto nuevo]; cada original debe aparecer exactamente una vez */
const RELOJ = "REC.estado==='rec'&&document.visibilityState==='visible'&&Date.now()-REC.ult>45000";
const PANT = 'try{if(navigator.wakeLock&&';
const comunes = [
  /* Google Play exige explicar el uso de la ubicación en segundo plano antes de pedir el permiso */
  ['function esperarGPS(){', 'function esperarGPS(){if(window.TKNativo&&!TKNativo.avisoUbicacion())return;'],
  ['REC.ult=Date.now();mostrarYo(c);', 'REC.ult=Date.now();if(!window.TKLOTE)mostrarYo(c);'],
  ['TL.clearLayers();pintarTrack(t,true);recUI();\n  if(REC.n%5', 'if(window.TKLOTE)return;TL.clearLayers();pintarTrack(t,true);recUI();\n  if(REC.n%5'],
  [RELOJ, '!window.TKNativo&&' + RELOJ],
  ['gs:Date.now(),hueco:true}', 'gs:Date.now(),hueco:!window.TKNativo}'],
];
const AJUSTES = {
  'mapa/index.html': [
    ...comunes,
    [PANT + 'REC', 'try{if(!window.TKNativo&&navigator.wakeLock&&REC'],
    ["REC.w=navigator.geolocation.watchPosition(onPos,()=>toast('No se recibe señal GPS. Active el GPS y permita el acceso.',4000),{enableHighAccuracy:true,maximumAge:0,timeout:30000});",
      "REC.w=TKNativo.seguir(REC.t,onPos,m=>toast(m,6000),()=>{if(!REC)return;TL.clearLayers();pintarTrack(REC.t,true);recUI();guardar();REC.gs=Date.now()});"],
    ['const dt=Date.now()-REC.ult;pedirPantalla();', 'if(window.TKNativo){TKNativo.leerYa();return}const dt=Date.now()-REC.ult;pedirPantalla();'],
    ['Grabando. Mantenga el mapa abierto y la pantalla encendida.', 'Grabando. Puede bloquear el teléfono o usar otras apps: el track continúa.'],
  ],
  'ver/index.html': [
    ...comunes,
    ["REC.w=navigator.geolocation.watchPosition(onPos,()=>toast('No se recibe señal GPS. Active el GPS y permita la ubicación.',4000),{enableHighAccuracy:true,maximumAge:0,timeout:30000});",
      "REC.w=TKNativo.seguir(REC.t,onPos,m=>toast(m,6000),()=>{if(!REC)return;TL.clearLayers();pintarTrack(REC.t,true);recUI();gmio();REC.gs=Date.now()});"],
    ["if(REC.estado==='rec'){const dt=Date.now()-REC.ult;pedirPantalla();", "if(REC.estado==='rec'){if(window.TKNativo){TKNativo.leerYa();recUI();return}const dt=Date.now()-REC.ult;pedirPantalla();"],
    ['Grabando. Mantenga el mapa abierto y la pantalla encendida.', 'Grabando. Puede bloquear el teléfono o usar otras apps: el track continúa.'],
  ],
  'index.html': [
    ['google:envolver(function(){return B().google()})', 'google:envolver(function(){return TKNativo.google().then(function(t){return B().googleNativo(t)})})'],
  ],
  /* ingreso con Google: Android entrega la credencial. «Ic» es signInWithCredential en el SDK compactado; la primera
     línea no cambia nada, solo comprueba que siga llamándose así. */
  'nube-sdk.js': [
    ['Ic(D(n),et.credential(e,t))', 'Ic(D(n),et.credential(e,t))'],
    ['google:async()=>{let n=new tt;', 'googleNativo:n=>Ic(re,tt.credential(n)),google:async()=>{let n=new tt;'],
  ],
  /* los archivos ya vienen dentro de la app: el service worker solo se ocupa de los mapas sin internet */
  'sw.js': [
    ["if(u.origin!==location.origin)return;", 'return;'],
  ],
};
for (const [f, l] of Object.entries(AJUSTES)) {
  const p = path.join(DEST, f);
  let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of l) {
    const n = s.split(a).length - 1;
    if (n !== 1) { console.error(`\nAJUSTE NO APLICADO en ${f}: se esperaba 1 vez y aparece ${n}:\n  ${a}\nLa web cambió; hay que actualizar scripts/preparar.mjs.`); process.exit(1); }
    s = s.replace(a, () => b);
  }
  if (f === 'sw.js') {
    const r = /const PAGES=\[[^\]]*\];/;
    if (!r.test(s)) { console.error('No se encontró PAGES en sw.js'); process.exit(1); }
    s = s.replace(r, 'const PAGES=[];');
  }
  fs.writeFileSync(p, s);
}

/* el puente con Android se carga antes que cualquier otro script */
let n = 0;
const poner = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) poner(p);
    else if (e.name.endsWith('.html')) {
      const s = fs.readFileSync(p, 'utf8');
      /* sin «viewport-fit=cover» Android deja libres la barra de la hora y la de navegación en todas las páginas */
      const v = s.replace(',viewport-fit=cover', '');
      if (/viewport-fit/.test(v)) { console.error('viewport-fit escrito de otra forma: ' + p); process.exit(1); }
      const t = v.replace(/<head[^>]*>|<meta charset[^>]*>/i, m => m + '<script src="/Tkabi-App/nativo/tkabi-nativo.js"></script>');
      if (t === v) { console.error('Sin <head>: ' + p); process.exit(1); }
      fs.writeFileSync(p, t); n++;
    }
  }
};
poner(DEST);
console.log(`Web lista en www/ (${n} páginas).`);
