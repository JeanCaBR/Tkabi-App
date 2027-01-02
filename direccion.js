/* Tkabi · la dirección oficial es tkabi-app.com. Este archivo solo actúa en la anterior (jeancabr.github.io/Tkabi-App):
   - si en ese navegador no hay nada guardado, lleva a la misma página de la dirección oficial (así siguen sirviendo los QR y enlaces viejos);
   - si hay proyectos guardados, se queda y avisa en el inicio, para que se puedan exportar.
   No apagar esa dirección ni quitar este archivo. */
(function(){
  if(location.hostname!=='jeancabr.github.io'||window.Capacitor||window.TKNativo)return;
  var NUEVA='https://tkabi-app.com/',RAIZ=/^\/Tkabi-App\//i,LS=localStorage,gi=Storage.prototype.getItem;
  var SC=/^(p:[^:]+:)?(primer-reporte|segundo-reporte|mapa-incendio|sci-cab|sci\d{3}|informe)$/,MIO=/^tkabi-visor-(notas|mio):/;
  var ver=/\/ver\//.test(location.pathname),inicio=/^\/Tkabi-App\/(index\.html)?$/i.test(location.pathname);
  function vacio(o){
    if(o==null||o==='')return true;if(Array.isArray(o))return o.every(vacio);
    if(typeof o==='object')return Object.keys(o).every(function(k){return k==='capa'||vacio(o[k])});return false;
  }
  function hay(){
    try{for(var i=0;i<LS.length;i++){var k=LS.key(i);
      if(!(MIO.test(k)||(!ver&&SC.test(k))))continue;
      var v=gi.call(LS,k);try{v=JSON.parse(v)}catch(e){}if(!vacio(v))return true;
    }}catch(e){}return false;
  }
  if(!hay()){if(navigator.onLine!==false)location.replace(NUEVA+location.pathname.replace(RAIZ,'').replace(/index\.html$/,'')+location.search+location.hash);return}
  if(!inicio)return;
  document.addEventListener('DOMContentLoaded',function(){
    var d=document.createElement('div');d.setAttribute('role','note');
    d.style.cssText='max-width:528px;margin:12px auto;padding:12px 16px;border:2px solid #e8a100;border-radius:12px;background:var(--card,#fff);color:var(--ink,#16211b);font:16px/1.45 system-ui,sans-serif';
    d.innerHTML='<b>Tkabi ahora está en <a style="color:inherit;white-space:nowrap" href="'+NUEVA+'">tkabi-app.com</a></b><br>En este navegador hay datos guardados con la dirección anterior. Si los necesita, expórtelos aquí y ábralos allá.';
    document.body.insertBefore(d,document.body.firstChild);
  });
})();
