/* Tkabi · GeoPDF de la cuadrícula: una hoja con el mapa recortado a la cuadrícula CRTM05 y con coordenadas,
   para abrirla en Avenza Maps, QGIS, ArcGIS o Acrobat. Código propio, sin librerías.
   La imagen se arma ya proyectada en CRTM05, así la cuadrícula sale recta y la escala es la misma en toda la hoja. */
(function(){
'use strict';
const PAPEL={carta:[612,792,'Carta'],doble:[792,1224,'Doble carta']},DPI=200,Q=DPI/72,MPT=.0254/72;
const NZ={mapa:19,topo:17,sat:18,orto:19,hojas:16},FON=['topo','sat','orto','hojas','mapa'];
const num=(n,d)=>n.toLocaleString('es-CR',{maximumFractionDigits:d||0});
const NAT=()=>window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()&&Capacitor.Plugins&&Capacitor.Plugins.CapacitorHttp;

/* ---------- fondo del mapa ---------- */
async function imagen(u){
  let b=null;
  try{const r=await fetch(u,{mode:'cors'});if(r.ok)b=await r.blob()}catch(e){}
  if(!b&&NAT()){ /* en la app se puede pedir directo cuando el servidor no permite usar la imagen en una página */
    try{const r=await NAT().get({url:u,responseType:'blob'});if(r.status===200&&typeof r.data==='string'){const s=atob(r.data.replace(/^data:[^,]*,/,'')),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);b=new Blob([a])}}catch(e){}
  }
  if(!b||!b.size)throw new Error('sin imagen');
  return createImageBitmap(b);
}
async function fondo(cx,F,id,aviso){
  const{C,xy,W,mw}=F,E1=C.e0+C.nc*C.paso,N1=C.n0+C.nf*C.paso,es=[];
  for(let i=0;i<=8;i++){const e=C.e0+(E1-C.e0)*i/8,n=C.n0+(N1-C.n0)*i/8;es.push(TKC.inv(e,C.n0),TKC.inv(e,N1),TKC.inv(C.e0,n),TKC.inv(E1,n))}
  const la=es.map(p=>p[0]),lo=es.map(p=>p[1]),S=Math.min(...la),N=Math.max(...la),O=Math.min(...lo),E=Math.max(...lo);
  let z=Math.max(1,Math.min(NZ[id],Math.round(Math.log2(156543.034*Math.cos((S+N)/2*Math.PI/180)/(W/mw))+.2))),r;
  const caja=()=>({x0:Math.floor((O+180)/360*2**z),x1:Math.floor((E+180)/360*2**z),y0:ty(N,z),y1:ty(S,z)});
  for(r=caja();(r.x1-r.x0+1)*(r.y1-r.y0+1)>150&&z>1;){z--;r=caja()}
  const wi=id==='orto'||id==='hojas'?await wmsInfo(id):null;
  const url=(x,y)=>wi?wmsUrl(id,wi,z,x,y):L.Util.template(base[id]._url,{s:'abc'[(x+y)%3],r:'',x,y,z});
  const l=[];for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++)l.push([x,y]);
  const lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI,lon=x=>x/2**z*360-180;
  let i=0,ok=0,mal=0;
  await Promise.all(Array.from({length:6},async()=>{
    while(i<l.length){
      const[x,y]=l[i++];
      try{
        const im=await imagen(url(x,y)),a=xy(lat(y),lon(x)),b=xy(lat(y),lon(x+1)),c=xy(lat(y+1),lon(x)),k=im.width,h=im.height;
        /* cada imagen se acomoda (gira y estira apenas) para pasar de la proyección web a CRTM05 */
        cx.setTransform((b[0]-a[0])/k,(b[1]-a[1])/k,(c[0]-a[0])/h,(c[1]-a[1])/h,a[0],a[1]);cx.drawImage(im,0,0,k+.7,h+.7);im.close&&im.close();ok++;
      }catch(e){mal++}
      aviso('Preparando el fondo… '+Math.round((ok+mal)/l.length*100)+' %');
    }
  }));
  cx.setTransform(1,0,0,1,0,0);
  if(ok<l.length*.5)throw new Error(navigator.onLine===false?'Para el fondo del mapa se necesita internet.':'No se pudo usar el fondo «'+MNOM[id]+'» en el PDF. Elija otro fondo e intente de nuevo.');
  return mal;
}

/* ---------- dibujos, como SVG ---------- */
function dibujos(F){
  const{xy,mw,mh,x0,y0,C}=F,u=Q*.75*.92,X=t=>esc(String(t)).replace(/'/g,'&#39;'),f=v=>v.toFixed(1),ve=o=>!TKCAR.oculto(o);
  const pt=p=>{const q=xy(p[0],p[1]);return f(q[0]-x0)+','+f(q[1]-y0)},pl=a=>a.map(pt).join(' ');
  const tr=(p,c,w,d,o)=>'<polyline points="'+p+'" fill="none" stroke="'+c+'" stroke-width="'+f(w*u)+'" stroke-linejoin="round" stroke-linecap="round"'+(d?' stroke-dasharray="'+d.split(' ').map(n=>f(n*u)).join(' ')+'"':'')+(o?' stroke-opacity="'+o+'"':'')+'/>';
  let s='';
  M.areas.filter(ve).forEach(a=>{const T=AT[atipo(a)],c=X(T[1]);s+='<polygon points="'+pl(a.pts)+'" fill="'+c+'" fill-opacity="'+T[3]+'" stroke="'+c+'" stroke-width="'+f(3*u)+'" stroke-linejoin="round"'+(T[2]?' stroke-dasharray="'+T[2].split(' ').map(n=>f(n*u)).join(' ')+'"':'')+'/>'});
  M.lines.filter(ve).forEach(l=>{const t=lt(l);if(!t)return;const p=pl(l.pts);s+=tr(p,'#000',t[3]+2.5,'','.5')+tr(p,X(t[1]),t[3],t[2])});
  M.tracks.filter(ve).forEach(t=>tsegs(t.pts).forEach(g=>{const p=pl(g);s+=tr(p,'#fff',6.500,'','.85')+tr(p,'#1d6fd8',3.500)}));
  /* cuadrícula */
  const cl=C.c||'#ffffff',osc=/^#(f|e|d)/i.test(cl)?'#000000':'#ffffff',g=[];
  for(let i=0;i<=C.nc;i++){const x=f(mw*i/C.nc);g.push('M'+x+' 0V'+f(mh))}for(let j=0;j<=C.nf;j++){const y=f(mh*j/C.nf);g.push('M0 '+y+'H'+f(mw))}
  s+='<path d="'+g.join('')+'" fill="none" stroke="'+osc+'" stroke-opacity=".28" stroke-width="'+f(2.200*u)+'"/><path d="'+g.join('')+'" fill="none" stroke="'+X(cl)+'" stroke-opacity=".75" stroke-width="'+f(.9*u)+'"/>';
  const txt=(x,y,t,z,c,b)=>'<text x="'+f(x)+'" y="'+f(y)+'" font-family="Arial,Roboto,sans-serif" font-weight="700" font-size="'+f(z*u)+'" text-anchor="middle" dominant-baseline="central" fill="'+c+'"'+(b?' stroke="'+b+'" stroke-width="'+f(2.600*u)+'" paint-order="stroke" stroke-linejoin="round"':'')+'>'+X(t)+'</text>';
  if(M.grid){gridLines(M.grid).forEach(l=>{const p=pl(l);s+=tr(p,'#000',4,'','.45')+tr(p,'#f5c400',2.200)});
    gridCells(M.grid).forEach(c=>{const q=xy(...centro(c.ring));s+=txt(q[0]-x0,q[1]-y0,c.n,20,'#f5c400','#000')})}
  M.marks.filter(ve).forEach(m=>{
    const k=SY[m.k];if(!k)return;const q=xy(m.lat,m.lng),x=q[0]-x0,y=q[1]-y0;if(x<-60||y<-60||x>mw+60||y>mh+60)return;
    if(k[1]==='tx'){s+=txt(x,y,m.txt||'',12,'#111','#fff');return}
    const r=12*u,w=k[1]==='sq'?Math.max(r,(k[3].length*3.700+5)*u):r;
    s+='<rect x="'+f(x-w)+'" y="'+f(y-r)+'" width="'+f(2*w)+'" height="'+f(2*r)+'" rx="'+f(k[1]==='sq'?4*u:r)+'" fill="'+X(m.color||k[2])+'" stroke="#fff" stroke-width="'+f(1.800*u)+'"/>';
    if(k[4])s+='<g transform="translate('+f(x-8*u)+' '+f(y-8*u)+') scale('+(16*u/24).toFixed(3)+')" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICON[k[4]]+'</g>';
    else if(k[1]==='cp')s+='<rect x="'+f(x-7*u)+'" y="'+f(y-2*u)+'" width="'+f(14*u)+'" height="'+f(4*u)+'" fill="#fff"/>';
    else s+=txt(x,y,k[3],10,'#fff');
    if(m.txt)s+=txt(x,y+r+7*u,m.txt,10,'#111','#fff');
  });
  return'<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.round(mw)+'" height="'+Math.round(mh)+'" viewBox="0 0 '+f(mw)+' '+f(mh)+'">'+s+'</svg>';
}
const svgImg=s=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('No se pudieron preparar los dibujos.'));i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)});

/* ---------- hoja ---------- */
const BON=[1,1.25,1.5,1.75,2,2.25,2.5,2.75,3,3.5,4,4.5,5,6,7,8,9,10];
const redonda=n=>{const p=10**Math.floor(Math.log10(n));return p*BON.find(b=>b*p>=n-1e-6)};
function formato(C,papel){
  const W=C.nc*C.paso,H=C.nf*C.paso,[a,b]=PAPEL[papel],AR=66,AB=92,LA=34;let r=null;
  [[a,b],[b,a]].forEach(([w,h])=>{const n=Math.max(W/(w-2*LA),H/(h-AR-AB))/MPT;if(!r||n<r.n)r={w,h,n}});
  const esc=redonda(r.n),mwp=W/(esc*MPT),mhp=H/(esc*MPT);
  return{pw:r.w,ph:r.h,esc,mwp,mhp,xp:(r.w-mwp)/2,yp:AR+Math.max(0,(r.h-AR-AB-mhp)/2),W,H};
}
async function crear(o,aviso){
  const C=M.cuad,F=formato(C,o.papel),cv=document.createElement('canvas');cv.width=Math.round(F.pw*Q);cv.height=Math.round(F.ph*Q);
  const cx=cv.getContext('2d',{alpha:false}),x0=F.xp*Q,y0=F.yp*Q,mw=F.mwp*Q,mh=F.mhp*Q;
  Object.assign(F,{C,x0,y0,mw,mh,xy:(la,ln)=>{const p=TKC.fwd(la,ln);return[x0+(p[0]-C.e0)/F.W*mw,y0+mh-(p[1]-C.n0)/F.H*mh]}});
  cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.imageSmoothingQuality='high';
  cx.save();cx.beginPath();cx.rect(x0,y0,mw,mh);cx.clip();cx.fillStyle='#eef0ea';cx.fillRect(x0,y0,mw,mh);
  const falt=await fondo(cx,F,o.fondo,aviso);aviso('Dibujando…');
  cx.drawImage(await svgImg(dibujos(F)),x0,y0,mw,mh);cx.restore();
  const T=(t,x,y,z,b,al,c,mx)=>{cx.font=(b?'700 ':'400 ')+z*Q+'px Arial,Roboto,sans-serif';cx.textAlign=al||'left';cx.textBaseline='middle';cx.fillStyle=c||'#16211b';let s=String(t);if(mx){while(s.length>3&&cx.measureText(s).width>mx*Q)s=s.slice(0,-2).trimEnd()+'…'}cx.fillText(s,x*Q,y*Q);return cx.measureText(s).width/Q};
  cx.strokeStyle='#16211b';cx.lineWidth=1.2*Q;cx.strokeRect(x0,y0,mw,mh);
  /* encabezado */
  const nom=TKP.act().nom,hoy=new Date().toLocaleString('es-CR',{dateStyle:'long',timeStyle:'short'});
  T(nom,34,25,17,true,'left','',F.pw-250);T(TKP.act().gen?'Mapa con cuadrícula de referencia':'Mapa del incendio con cuadrícula de referencia',34,42,9,false,'left','#55625a');
  T('Tkabi App',F.pw-34,24,12,true,'right','#1f4d3a');T(hoy,F.pw-34,41,8.500,false,'right','#55625a');
  /* nombres de las líneas, por fuera del mapa */
  const cp=F.mwp/C.nc,kx=Math.max(1,Math.ceil(15/cp)),ky=Math.max(1,Math.ceil(10/cp));
  for(let i=0;i<=C.nc;i+=kx){const x=F.xp+cp*i;T(TKG.nv(C,i),x,F.yp-7,7.500,true,'center');T(TKG.nv(C,i),x,F.yp+F.mhp+7.500,7.500,true,'center')}
  for(let j=0;j<=C.nf;j+=ky){const y=F.yp+F.mhp-cp*j;T(TKG.nh(C,j),F.xp-4,y,7.500,true,'right');T(TKG.nh(C,j),F.xp+F.mwp+4,y,7.500,true,'left')}
  /* pie: escala, norte, sistema de coordenadas y leyenda */
  let y=F.ph-68;const seg=redonda(F.esc*MPT*28),sp=seg/(F.esc*MPT);
  for(let i=0;i<4;i++){cx.fillStyle=i%2?'#fff':'#16211b';cx.fillRect((34+sp*i)*Q,y*Q,sp*Q,4*Q);cx.lineWidth=.6*Q;cx.strokeRect((34+sp*i)*Q,y*Q,sp*Q,4*Q)}
  T('0',34,y-5,7,false,'center');T(num(seg*2),34+sp*2,y-5,7,false,'center');T(num(seg*4)+' m',34+sp*4,y-5,7,false,'center');
  T('Escala 1:'+num(F.esc)+' en papel '+PAPEL[o.papel][2].toLowerCase()+' impreso al 100 %',34,y+13,7.500,true);
  T('CR-SIRGAS / CRTM05 · líneas cada '+num(C.paso)+' m · E '+num(C.e0)+' a '+num(C.e0+F.W)+' · N '+num(C.n0)+' a '+num(C.n0+F.H),34,y+24,7.500);
  const cr=CRED[o.fondo][1].replace(/ Fondo:.*$/,'');T('Fondo: '+cr+' Áreas y posiciones aproximadas; verifique en el terreno.',34,y+53,6.500,false,'left','#55625a',F.pw-68);
  let lx=34,ly=y+36;const vis=o=>!TKCAR.oculto(o),le=new Map();
  M.areas.filter(vis).forEach(a=>{const t=AT[atipo(a)];le.set(t[0]+t[1],[t[0],t[1],7])});M.lines.filter(vis).forEach(l=>{const t=lt(l);if(t)le.set(t[0]+t[1],[t[0],t[1],2.500])});if(M.tracks.some(vis))le.set('tk',['Track','#1d6fd8',2.500]);
  for(const[n,c,h]of le.values()){cx.font='400 '+7*Q+'px Arial,Roboto,sans-serif';const w=cx.measureText(n).width/Q+24;if(lx+w>F.pw-70){lx=34;ly+=9;if(ly>y+46)break}cx.fillStyle=c;cx.fillRect(lx*Q,(ly-h/2)*Q,11*Q,h*Q);cx.lineWidth=.4*Q;cx.strokeRect(lx*Q,(ly-h/2)*Q,11*Q,h*Q);T(n,lx+14,ly,7);lx+=w}
  const nx=F.pw-48,ny=y+8;cx.fillStyle='#16211b';cx.beginPath();cx.moveTo(nx*Q,(ny-16)*Q);cx.lineTo((nx+7)*Q,(ny+8)*Q);cx.lineTo(nx*Q,(ny+3)*Q);cx.lineTo((nx-7)*Q,(ny+8)*Q);cx.closePath();cx.fill();T('N',nx,ny+16,10,true,'center');
  aviso('Guardando el PDF…');
  const jpg=new Uint8Array(await(await new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(new Error('No hay memoria suficiente para crear el PDF.')),'image/jpeg',.87))).arrayBuffer());
  const pdf=armar(jpg,cv.width,cv.height,F,C,nom);cv.width=cv.height=1;return{pdf,falt};
}

/* ---------- PDF con georreferencia (ISO 32000, /Measure /GEO) ---------- */
const WKT='PROJCS["CRTM05",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",-84.0],PARAMETER["Scale_Factor",0.9999],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
function armar(jpg,w,h,F,C,nom){
  const te=new TextEncoder(),pz=[],of=[];let n=0;const add=b=>{const a=typeof b==='string'?te.encode(b):b;pz.push(a);n+=a.length};
  const obj=(i,...b)=>{of[i]=n;add(i+' 0 obj\n');b.forEach(add);add('\nendobj\n')};
  const u16='<FEFF'+[...nom+' · Tkabi App'].flatMap(c=>c.length>1?[c.charCodeAt(0),c.charCodeAt(1)]:[c.charCodeAt(0)]).map(c=>c.toString(16).padStart(4,'0')).join('')+'>';
  const E1=C.e0+F.W,N1=C.n0+F.H,gp=[[C.e0,C.n0],[C.e0,N1],[E1,N1],[E1,C.n0]].map(p=>TKC.inv(p[0],p[1])).map(p=>p[0].toFixed(9)+' '+p[1].toFixed(9)).join(' ');
  const bb=[F.xp,F.ph-F.yp-F.mhp,F.xp+F.mwp,F.ph-F.yp].map(v=>v.toFixed(4)).join(' '),ct='q '+F.pw+' 0 0 '+F.ph+' 0 0 cm /I Do Q';
  add('%PDF-1.7\n');add(new Uint8Array([37,226,227,207,211,10]));
  obj(1,'<</Type/Catalog/Pages 2 0 R/Extensions<</ADBE<</BaseVersion/1.7/ExtensionLevel 3>>>>>>');
  obj(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+F.pw+' '+F.ph+']/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R/VP[<</Type/Viewport/Name(Mapa)/BBox['+bb+']/Measure 6 0 R>>]>>');
  obj(4,'<</Length '+ct.length+'>>\nstream\n'+ct+'\nendstream');
  obj(5,'<</Type/XObject/Subtype/Image/Width '+w+'/Height '+h+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+jpg.length+'>>\nstream\n',jpg,'\nendstream');
  obj(6,'<</Type/Measure/Subtype/GEO/Bounds[0 0 0 1 1 1 1 0]/GPTS['+gp+']/LPTS[0 0 0 1 1 1 1 0]/GCS 7 0 R/PDU[/M/SQM/DEG]>>');
  obj(7,'<</Type/PROJCS/WKT('+WKT+')>>');
  obj(8,'<</Title '+u16+'/Creator(Tkabi App)>>');
  const x=n;add('xref\n0 9\n0000000000 65535 f \n'+of.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size 9/Root 1 0 R/Info 8 0 R>>\nstartxref\n'+x+'\n%%EOF\n');
  const s=new Uint8Array(n);let p=0;pz.forEach(a=>{s.set(a,p);p+=a.length});return s;
}

/* ---------- ventana «Descargar» ---------- */
const D=document.createElement('dialog');D.id='dgp';document.body.appendChild(D);
const st=document.createElement('style');
st.textContent=`dialog#dgp{box-sizing:border-box;width:min(94vw,430px);max-height:92vh;overflow:auto;border:0;border-radius:16px;padding:18px;background:var(--card);color:var(--ink);font:16px/1.4 system-ui,sans-serif}dialog#dgp::backdrop{background:#0009}
#dgp h2{margin:0 0 12px;font-size:20px;overflow-wrap:anywhere}#dgp section{border:1.5px solid var(--line);border-radius:12px;padding:12px;margin:0 0 12px}#dgp h3{margin:0 0 2px;font-size:17px}#dgp p{margin:0 0 9px;font-size:14.5px;color:var(--mut)}
#dgp label{display:grid;grid-template-columns:78px 1fr;align-items:center;gap:8px;margin:0 0 8px;font-size:15px}#dgp select{box-sizing:border-box;width:100%;min-width:0;min-height:44px;font:16px system-ui,sans-serif;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);padding:0 8px}
#dgp .g{display:flex;gap:8px}#dgp button{flex:1;min-height:46px;padding:0 12px;border:2px solid var(--pri);border-radius:10px;background:transparent;color:var(--pri);font:700 15px system-ui,sans-serif;cursor:pointer}#dgp button.m{background:var(--pri);color:var(--onpri,#fff)}#dgp button:disabled{opacity:.5}
#dgp .es{min-height:0;margin:8px 0 0;font-weight:600;color:var(--ink)}#dgp .es:empty{display:none}#dgp .es.mal{color:#c92a2a}`;
document.head.appendChild(st);
const FM=[['kmz','KMZ (Google Earth, con fotos)'],['kml','KML'],['gpkg','GeoPackage (QGIS)'],['json','GeoJSON'],['gpx','GPX (puntos y tracks)']];
function abrir(){
  const C=M.cuad,hay=TKCAR.CL.some(k=>M[k].length),fo=FON.includes(M.capa)?M.capa:'topo',sh=!!navigator.share;let papel='carta';try{papel=localStorage.getItem('tkabi-papel')||papel}catch(e){}
  const bt=(a,s)=>'<div class="g">'+(sh?'<button type="button" data-a="'+a+'-c"'+(s?'':' disabled')+'>Compartir</button>':'')+'<button type="button" class="m" data-a="'+a+'-d"'+(s?'':' disabled')+'>Descargar</button></div>';
  D.innerHTML='<h2>Descargar «'+esc(TKP.act().nom)+'»</h2><section><h3>GeoPDF de la cuadrícula</h3>'+(C?'<p>Una hoja con el mapa recortado a la cuadrícula. Sirve para imprimir y para ubicarse en Avenza Maps o QGIS.</p><label>Papel<select id="gpp">'+Object.keys(PAPEL).map(k=>'<option value="'+k+'"'+(k===papel?' selected':'')+'>'+PAPEL[k][2]+' · 1:'+num(formato(C,k).esc)+'</option>').join('')+'</select></label><label>Fondo<select id="gpf">'+FON.map(k=>'<option value="'+k+'"'+(k===fo?' selected':'')+'>'+esc(MNOM[k])+'</option>').join('')+'</select></label>'+bt('pdf',true)+'<p class="es" id="gpe" role="status"></p>'
    :'<p>Este mapa todavía no tiene cuadrícula. Créela sobre la zona que quiere imprimir y vuelva a «Descargar».</p><div class="g"><button type="button" class="m" data-a="cuad">Crear cuadrícula</button></div>')+'</section>'
   +'<section><h3>Datos del mapa</h3><p>'+(hay?'Áreas, líneas, puntos y tracks. Para bajar solo algunas carpetas, use «Directorio».':'Este mapa todavía no tiene dibujos.')+'</p><label>Formato<select id="gpd">'+FM.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join('')+'</select></label>'+bt('dat',hay)+'</section><div class="g"><button type="button" data-a="x">Cerrar</button></div>';
  if(!D.open)D.showModal();
}
let ocup=false;
D.addEventListener('cancel',e=>{if(ocup)e.preventDefault()});
D.onclick=async e=>{
  if(e.target===D&&!ocup){D.close();return}
  const b=e.target.closest('button[data-a]');if(!b||ocup)return;const a=b.dataset.a;
  if(a==='x'){D.close();return}
  if(a==='cuad'){D.close();$('#bcuad').click();return}
  ACC=a.endsWith('-c')?'compartir':'bajar';XS=null;XT=TKP.act().nom;
  if(a.startsWith('dat')){const f=$('#gpd').value;D.close();try{await EXP[f]()}catch(x){alert(x.message)}XT='';ACC='bajar';return}
  const E=$('#gpe'),av=(t,m)=>{E.textContent=t;E.classList.toggle('mal',!!m)},bs=D.querySelectorAll('button,select');
  const o={papel:$('#gpp').value,fondo:$('#gpf').value};try{localStorage.setItem('tkabi-papel',o.papel)}catch(x){}
  ocup=true;bs.forEach(q=>{q.disabled=true});av('Preparando…');
  try{
    const r=await crear(o,av),n=XN()+'.pdf';await bajar(n,r.pdf,'application/pdf');
    av('Listo: '+n+(r.falt?'. Faltaron '+r.falt+' partes del fondo; con mejor señal puede repetirlo.':''));
  }catch(x){av(x.message||'No se pudo crear el PDF.',true)}
  ocup=false;bs.forEach(q=>{q.disabled=false});XT='';ACC='bajar';
};
window.TKGEO={abrir,crear,cerrar(){if(D.open){if(!ocup)D.close();return true}return false}};
if(/[?&]descargar\b/.test(location.search)){try{history.replaceState(null,'',location.pathname+(TKP.act().gen?'?g=1':''))}catch(e){}setTimeout(abrir,500)}
})();
