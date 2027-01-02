/* Tkabi App · funciona sin internet. VERSION se cambia en cada publicación. */
const VERSION='20270102-003000',SHELL='tkabi-app-'+VERSION,TILES='tkabi-tiles';
const PAGES=['./','primer-reporte/','segundo-reporte/','mapa/','ver/','direccion.js','panel.css','seguir.js','carpetas.js','drive.js','geopdf.js','editar.js','ubic.js','emer.js','madera.js','sql-wasm.js','sql-wasm.wasm','mapa/pdf.min.js','mapa/pdf.worker.min.js','ver/pdf.min.js','ver/pdf.worker.min.js','sci-201/','sci-202/','sci-205/','sci-206/','sci-207/','sci-211/','informe-situacion/','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','avisos/','terminos/','eliminar-cuenta/','privacidad/'];
const TILEHOSTS=['geos0.snitcr.go.cr','geos1.snitcr.go.cr'],VETADOS=['tile.openstreetmap.org','server.arcgisonline.com'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>Promise.all(PAGES.map(u=>c.add(u).catch(()=>0)))).then(()=>self.skipWaiting()))});
/* OpenStreetMap y Esri ya no se guardan sin internet: se borran las teselas que quedaron de versiones anteriores */
async function limpiarVetados(){try{const c=await caches.open(TILES);for(const r of await c.keys())if(VETADOS.includes(new URL(r.url).hostname))await c.delete(r)}catch(e){}}
self.addEventListener('activate',e=>{e.waitUntil(limpiarVetados().then(()=>caches.keys()).then(k=>Promise.all(k.filter(n=>n.startsWith('tkabi-app-')&&n!==SHELL).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(TILEHOSTS.includes(u.hostname)){
    e.respondWith(caches.open(TILES).then(c=>c.match(r.url,{ignoreVary:true}).then(m=>m||fetch(r))));
    return;
  }
  if(u.hostname==='tiles.openfreemap.org'){e.respondWith(libre(r,u));return}
  if(u.origin!==location.origin)return;
  e.respondWith(caches.open(SHELL).then(async c=>{
    const m=await c.match(r,{ignoreSearch:true});
    const net=fetch(r).then(x=>{if(x&&x.ok)c.put(r,x.clone());return x}).catch(()=>null);
    if(m){e.waitUntil(net);return m}
    const x=await net;
    return x||(await c.match('./'))||Response.error();
  }));
});

/* OpenFreeMap: teselas y letras salen del dispositivo si ya están guardadas; el estilo, el índice y los íconos se piden a internet (con espera corta) y, si no hay señal, salen de lo guardado. */
async function libre(r,u){
  const c=await caches.open(TILES),fijo=/\/\d+\/\d+\/\d+\.\w+$/.test(u.pathname)||u.pathname.startsWith('/fonts/');
  const m=await c.match(r.url,{ignoreVary:true});
  if(fijo){
    if(m)return m;
    const x=await fetch(r);if(x.ok&&u.pathname.startsWith('/fonts/'))c.put(r.url,x.clone());return x;
  }
  try{
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),m?4000:20000);
    const x=await fetch(r.url,{signal:ac.signal,cache:'no-cache'});clearTimeout(t);
    if(x.ok){c.put(r.url,x.clone());return x}
    return m||x;
  }catch(err){if(m)return m;throw err}
}
