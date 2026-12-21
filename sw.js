/* Tkabi App · funciona sin internet. VERSION se cambia en cada publicación. */
const VERSION='20261221-134110',SHELL='tkabi-app-'+VERSION,TILES='tkabi-tiles';
const PAGES=['./','primer-reporte/','segundo-reporte/','mapa/','ver/','sql-wasm.js','sql-wasm.wasm','mapa/pdf.min.js','mapa/pdf.worker.min.js','ver/pdf.min.js','ver/pdf.worker.min.js','sci-201/','sci-202/','sci-205/','sci-206/','sci-207/','sci-211/','informe-situacion/','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
const TILEHOSTS=['tile.openstreetmap.org','server.arcgisonline.com'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>Promise.all(PAGES.map(u=>c.add(u).catch(()=>0)))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('tkabi-app-')&&n!==SHELL).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(TILEHOSTS.includes(u.hostname)){
    e.respondWith(caches.open(TILES).then(c=>c.match(r.url).then(m=>m||fetch(r))));
    return;
  }
  if(u.origin!==location.origin)return;
  e.respondWith(caches.open(SHELL).then(async c=>{
    const m=await c.match(r,{ignoreSearch:true});
    const net=fetch(r).then(x=>{if(x&&x.ok)c.put(r,x.clone());return x}).catch(()=>null);
    if(m){e.waitUntil(net);return m}
    const x=await net;
    return x||(await c.match('./'))||Response.error();
  }));
});
