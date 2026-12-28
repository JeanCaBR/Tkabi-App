/* Tkabi · árboles y madera: medidas, volumen (m³) y pulgadas madereras ticas (PMT). Lo usan el mapa y el visor.
   Árbol (ARB): m.mad={id,esp,d,hc,ht,ff,tz:[{a,b,l,n}]}. Madera: m.mad={tz:[{a,b,l,n,esp,id}],pz:[{g,a,l,n,esp,id}]}, con trozas (tz),
   piezas aserradas (pz) o las dos; el símbolo lo dice: MAD solo trozas, MAS solo aserrada, MTA ambas.
   Siempre se guarda igual: diámetros en cm; grueso y ancho en pulgadas; largos y alturas en m; n = cantidad de piezas iguales.
   ut y up ({d,l}) solo recuerdan en qué unidades se escribieron las trozas y las piezas, para mostrarlas así. */
(function(){
'use strict';
if(window.TKMAD)return;
const PMT_T=362,PMT_A=462,FF=.7,PULG=.0254; /* PMT por m³ en troza y aserrada (valores aproximados usados en Costa Rica) */
const ESPS=['Almendro','Caoba','Cedro amargo','Cenízaro','Ciprés','Cocobolo','Espavel','Eucalipto','Gallinazo','Guanacaste','Guapinol','Laurel','Melina','Pino','Pochote','Roble de sabana','Ron ron','Teca'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=v=>{const n=typeof v==='number'?v:parseFloat(String(v==null?'':v).trim().replace(',','.'));return isFinite(n)&&n>0?n:0};
const f=(n,d)=>{const p=n.toFixed(d).split('.');return p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0')+(p[1]?','+p[1]:'')};
const val=v=>v===0||v?String(v).replace('.',','):'';
const es=k=>k==='ARB'||k==='MAD'||k==='MAS'||k==='MTA';
/* unidades: cuánto vale cada una en la unidad en que se guarda. Vara de 0,84 m (4 varas = 3,36 m) */
const VARA=.84,FD={t:{cm:1,pulg:2.54},p:{cm:1/2.54,pulg:1}},FLA={m:1,vara:VARA},UDEF={t:{d:'cm',l:'m'},p:{d:'pulg',l:'m'}};
const unid=(u,s)=>({d:u&&FD[s][u.d]?u.d:UDEF[s].d,l:u&&FLA[u.l]?u.l:UDEF[s].l});
const conv=(v,k)=>num(v)?+(num(v)/k).toFixed(3):0;
/* área del círculo en m², con el diámetro en cm */
const circ=d=>Math.PI/4*Math.pow(d/100,2);
/* Smalian: promedio de las áreas de los dos extremos por el largo. Con un solo diámetro la troza se toma como un cilindro. */
const vTroza=t=>{const a=num(t.a),b=num(t.b)||a;return(circ(a)+circ(b))/2*num(t.l)*(num(t.n)||1)};
const vPieza=p=>num(p.g)*PULG*num(p.a)*PULG*num(p.l)*(num(p.n)||1);
const vPie=x=>circ(num(x.d))*num(x.hc)*Math.min(1,num(x.ff)||FF);
/* volumen que cuenta de cada punto: en un árbol, las trozas medidas si las hay; si no, la estimación en pie */
function calc(m){
  const x=m.mad||{},arb=m.k==='ARB',G={t:{n:0,v:0,p:0},p:{n:0,v:0,p:0}};
  const filas=(l,s)=>(Array.isArray(l)?l:[]).map(t=>{const v=s==='p'?vPieza(t):vTroza(t),ft=s==='p'?PMT_A:PMT_T,g=G[s];g.n+=num(t.n)||1;g.v+=v;g.p+=v*ft;return{t,s,v,p:v*ft}});
  const fil=filas(x.tz,'t').concat(arb?[]:filas(x.pz,'p')),suma=G.t.v+G.p.v,pie=arb?vPie(x):0;
  return{v:arb&&!suma?pie:suma,pmt:arb&&!suma?pie*PMT_T:G.t.p+G.p.p,fil,suma,pie,med:suma>0,tro:G.t,ase:G.p,ut:unid(x.ut,'t'),up:unid(x.up,'p')};
}
const vol=v=>f(v,3)+' m³',ambos=(v,p)=>vol(v)+' · '+f(p,0)+' PMT';
const pieza=n=>n+(n===1?' pieza':' piezas'),troza=n=>n+(n===1?' troza':' trozas');
const cid=s=>String(s==null?'':s).trim().toLowerCase().replace(/^0+(?=\d)/,'');
/* rótulo corto del punto cuando no tiene nombre */
const etiq=m=>{if(!es(m.k)||!m.mad)return'';if(m.k==='ARB')return m.mad.id?'N.º '+m.mad.id:(m.mad.esp||'');const c=calc(m);return c.v?f(c.v,2)+' m³':''};
const med=(q,c)=>{
  const t=q.t,p=q.s==='p',u=p?c.up:c.ut,D=v=>val(conv(v,FD[q.s][u.d])),l=val(conv(t.l,FLA[u.l]))+' '+(u.l==='m'?'m':'varas');
  return p?D(t.g)+' × '+D(t.a)+' '+u.d+' × '+l:(num(t.b)&&num(t.b)!==num(t.a)?D(t.a)+' / '+D(t.b):D(t.a||t.b))+' '+u.d+' × '+l;
};
/* detalle en texto, para las descargas */
function texto(m){
  if(!es(m.k)||!m.mad)return'';const x=m.mad,c=calc(m),o=[];
  if(m.k==='ARB'){
    o.push([x.esp&&'Especie: '+x.esp,x.id&&'Árbol N.º '+x.id].filter(Boolean).join(' · '),[num(x.d)&&'Diámetro '+val(x.d)+' cm',num(x.hc)&&'altura comercial '+val(x.hc)+' m',num(x.ht)&&'altura total '+val(x.ht)+' m'].filter(Boolean).join(', '));
    if(c.pie)o.push('Estimado en pie (factor '+val(num(x.ff)||FF)+'): '+ambos(c.pie,c.pie*PMT_T));
  }
  const n={t:0,p:0};
  c.fil.forEach(q=>o.push((q.s==='p'?'Pieza aserrada ':'Troza ')+(++n[q.s])+': '+med(q,c)+(num(q.t.n)>1?' × '+q.t.n:'')+' = '+vol(q.v)+([q.t.esp,q.t.id&&'árbol N.º '+q.t.id].filter(Boolean).map(s=>', '+s).join(''))));
  if(c.tro.v&&c.ase.v)o.push('En troza: '+ambos(c.tro.v,c.tro.p),'Aserrada: '+ambos(c.ase.v,c.ase.p));
  if(c.med)o.push('Total: '+ambos(c.v,c.pmt));return o.filter(Boolean).join('\n');
}
const des=m=>[m.des||'',texto(m)].filter(Boolean).join('\n');
const especies=m=>{const x=m.mad||{};return m.k==='ARB'?(x.esp||''):[...new Set(calc(m).fil.map(q=>q.t.esp).filter(Boolean))].join(', ')};
const datos=m=>{if(!es(m.k)||!m.mad)return null;const c=calc(m);return{esp:especies(m),v:Math.round(c.v*1e4)/1e4,pmt:Math.round(c.pmt*10)/10}};
/* detalle para la ventana del punto */
function html(m){
  if(!es(m.k)||!m.mad)return'';estilo();const x=m.mad,c=calc(m),d=[];
  if(m.k==='ARB'){[['Especie',esc(x.esp)],['Árbol N.º',esc(x.id)],['Diámetro',num(x.d)?val(x.d)+' cm':''],['Altura comercial',num(x.hc)?val(x.hc)+' m':''],['Altura total',num(x.ht)?val(x.ht)+' m':''],['Estimado en pie',c.pie?vol(c.pie)+' (factor '+val(num(x.ff)||FF)+')':'']].forEach(q=>{if(q[1])d.push('<tr><td>'+q[0]+'</td><td>'+q[1]+'</td></tr>')})}
  const fila=q=>'<tr><td>'+esc(med(q,c))+(num(q.t.n)>1?' <b>×'+num(q.t.n)+'</b>':'')+(q.t.esp||q.t.id?'<small>'+esc([q.t.esp,q.t.id&&'árbol N.º '+q.t.id].filter(Boolean).join(', '))+'</small>':'')+'</td><td>'+vol(q.v)+'</td></tr>';
  const gr=(s,t,g)=>g.v?(m.k==='ARB'?'':'<tr class="h"><td>'+t+'</td><td>'+ambos(g.v,g.p)+'</td></tr>')+c.fil.filter(q=>q.s===s).map(fila).join(''):'';
  const l=gr('t','En troza',c.tro)+gr('p','Aserrada',c.ase);
  return'<div class="tkmd">'+(d.length?'<table>'+d.join('')+'</table>':'')+(l?'<div class="ls"><table>'+l+'</table></div>':'')+(c.v?'<p>'+(c.tro.v&&c.ase.v?'Total: ':'')+ambos(c.v,c.pmt)+'</p>':'')+'</div>';
}
/* ---------- sumatoria ---------- */
function sumar(marks){
  const l=marks.filter(m=>es(m.k)&&m.mad),R={arb:{n:0,v:0,p:0},tro:{n:0,v:0,p:0},ase:{n:0,v:0,p:0},esp:{},rep:0,v:0,p:0,l:[]};
  /* si la madera de un árbol ya se apuntó con su número, ese árbol no se suma otra vez */
  const ya=new Set();l.forEach(m=>{if(m.k!=='ARB')calc(m).fil.forEach(q=>{if(q.v&&cid(q.t.id))ya.add(cid(q.t.id))})});
  const E=(e,v,p)=>{const k=String(e||'').trim()||'Sin especie',c=k.toLowerCase(),o=R.esp[c]||(R.esp[c]={nom:k,v:0,p:0});o.v+=v;o.p+=p};
  l.forEach(m=>{
    const c=calc(m),dup=m.k==='ARB'&&!!cid(m.mad.id)&&ya.has(cid(m.mad.id)),mas=(g,n,v,p)=>{g.n+=n;g.v+=v;g.p+=p};
    if(m.k==='ARB')mas(R.arb,1,c.v,c.pmt);else{mas(R.tro,c.tro.n,c.tro.v,c.tro.p);mas(R.ase,c.ase.n,c.ase.v,c.ase.p)}
    R.l.push({m,c,dup});if(dup){R.rep++;return}
    R.v+=c.v;R.p+=c.pmt;if(m.k==='ARB')E(m.mad.esp,c.v,c.pmt);else c.fil.forEach(q=>E(q.t.esp,q.v,q.p));
  });
  return R;
}
function resumen(marks){
  const R=sumar(marks);if(!R.l.length)return'';estilo();
  const fila=(t,g,n)=>g.n?'<tr><td>'+t+'<small>'+n+'</small></td><td>'+f(g.v,3)+'</td><td>'+f(g.p,0)+'</td></tr>':'';
  const e=Object.values(R.esp).filter(x=>x.v).sort((a,b)=>b.v-a.v);
  return'<h3>Madera</h3><div class="tkmd gr"><table><thead><tr><th></th><th>m³</th><th>PMT</th></tr></thead><tbody>'
   +fila('Árboles',R.arb,R.arb.n+(R.arb.n===1?' árbol':' árboles'))+fila('Madera en troza',R.tro,troza(R.tro.n))+fila('Madera aserrada',R.ase,pieza(R.ase.n))
   +'</tbody><tfoot><tr><td>Total</td><td>'+f(R.v,3)+'</td><td>'+f(R.p,0)+'</td></tr></tfoot></table>'
   +(R.rep?'<p class="n">'+(R.rep===1?'Un árbol no se sumó al total porque su madera ya está apuntada con el mismo número.':R.rep+' árboles no se sumaron al total porque su madera ya está apuntada con el mismo número.')+'</p>':'')
   +(e.length>1||(e[0]&&e[0].nom!=='Sin especie')?'<table><thead><tr><th>Por especie</th><th>m³</th><th>PMT</th></tr></thead><tbody>'+e.map(x=>'<tr><td>'+esc(x.nom)+'</td><td>'+f(x.v,3)+'</td><td>'+f(x.p,0)+'</td></tr>').join('')+'</tbody></table>':'')
   +'<p class="n">PMT aproximadas: '+PMT_T+' por m³ en troza o en pie y '+PMT_A+' por m³ aserrada.</p></div><button type="button" class="tkmb" data-madcsv="1">Descargar tabla para Excel</button>';
}
/* tabla con una fila por troza, pieza o árbol (se abre en Excel: separada por punto y coma, con coma decimal) */
function csv(marks,ruta){
  const R=sumar(marks),n=(v,d)=>v?String(+v.toFixed(d)).replace('.',','):'',t=s=>{s=String(s==null?'':s).replace(/\s+/g,' ').trim();if(/^[=+\-@]/.test(s))s="'"+s;return/[;"]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const o=[['Tipo','Nombre','Especie','N.º de árbol','Cantidad','Diámetro 1 (cm)','Diámetro 2 (cm)','Grueso (pulg)','Ancho (pulg)','Largo (m)','Altura comercial (m)','Altura total (m)','Factor de forma','Volumen (m³)','PMT','Entra en el total','Latitud','Longitud','Carpeta','Descripción'].join(';')];
  R.l.forEach(({m,c,dup})=>{
    const x=m.mad,fin=[n(m.lat,6),n(m.lng,6),t(ruta?ruta(m):''),t(m.des)],si=dup?'No':'Sí',nom=t(m.txt);
    if(m.k==='ARB')o.push(['Árbol en pie',nom,t(x.esp),t(x.id),'1',n(num(x.d),2),'','','','',n(num(x.hc),2),n(num(x.ht),2),n(num(x.ff)||FF,2),n(c.pie,4),n(c.pie*PMT_T,1),c.med?'No':si].concat(fin).join(';'));
    c.fil.forEach(q=>{const as=q.s==='p';o.push([m.k==='ARB'?'Troza de árbol':as?'Aserrada':'Troza',nom,t(m.k==='ARB'?x.esp:q.t.esp),t(m.k==='ARB'?x.id:q.t.id),String(num(q.t.n)||1),as?'':n(num(q.t.a),2),as?'':n(num(q.t.b)||num(q.t.a),2),as?n(num(q.t.g),2):'',as?n(num(q.t.a),2):'',n(num(q.t.l),2),'','','',n(q.v,4),n(q.p,1),si].concat(fin).join(';'))});
  });
  o.push('');o.push(['Total','','','','','','','','','','','','',n(R.v,4),n(R.p,1)].join(';'));
  return new Blob(['\ufeff'+o.join('\r\n')],{type:'text/csv;charset=utf-8'});
}

/* ---------- formulario ---------- */
let puesto=false;
function estilo(){
  if(puesto)return;puesto=true;const s=document.createElement('style');
  s.textContent=`
.tkmd{margin:6px 0;font-size:13.5px}.tkmd table{border-collapse:collapse;width:100%}.tkmd td,.tkmd th{padding:4px 0;border-bottom:1px solid #0002;text-align:left;vertical-align:top;font-weight:400}.tkmd td:not(:first-child),.tkmd th:not(:first-child){text-align:right;padding-left:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.tkmd .h td{font-weight:700;padding-top:7px}
.tkmd small{display:block;opacity:.75;font-size:12px}.tkmd .ls{max-height:210px;overflow:auto}.tkmd p{margin:7px 0 0;font-weight:700;font-size:14.5px}
.tkmd.gr{font-size:15px}.tkmd.gr td,.tkmd.gr th{padding:7px 0;border-color:var(--line)}.tkmd.gr th{color:var(--mut);font-size:13px}.tkmd.gr tfoot td{font-weight:700;border-bottom:0;border-top:2px solid var(--ink)}.tkmd.gr table+table,.tkmd.gr .n+table{margin-top:12px}.tkmd.gr .n{font-weight:400;font-size:13px;line-height:1.4;color:var(--mut)}
.tkmb{width:100%;min-height:48px;margin:6px 0 4px;font:700 15px system-ui,sans-serif;border-radius:12px;border:0;background:var(--bg);color:var(--pri);cursor:pointer}
#tkfex .g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#tkfex .g.d{grid-template-columns:1.5fr 1fr}
#tkfex .g>div{min-width:0;display:flex;flex-direction:column;justify-content:flex-end}dialog#tkf #tkfex .g label{margin:8px 0 3px;font-size:12.5px;line-height:1.2;display:flex;align-items:flex-end;min-height:30px}dialog#tkf #tkfex .g.d label{min-height:0}
dialog#tkf #tkfex input{padding:8px;min-width:0}
#tkfex .r{margin:12px 0 0;padding:11px 13px;border-radius:12px;background:var(--sel,#dff0e5);font-size:14px;line-height:1.4}#tkfex .r b{display:block;font-size:18px;line-height:1.3;font-variant-numeric:tabular-nums}
#tkfex h4{margin:18px 0 0;font:700 15px system-ui,sans-serif}#tkfex .y{margin:3px 0 0;font-size:13px;line-height:1.4;color:var(--mut)}
#tkfex .t{margin:10px 0 0;padding:4px 11px 11px;border:1.5px solid var(--line);border-radius:13px}
#tkfex .c{display:flex;align-items:center;gap:8px;min-height:40px}#tkfex .c b{flex:1;font-size:14px;font-variant-numeric:tabular-nums}#tkfex .c button{flex:none;width:40px;height:40px;margin-right:-7px;border:0;border-radius:50%;background:transparent;color:#c92a2a;font:700 16px system-ui;cursor:pointer}
#tkfex .a{width:100%;min-height:46px;margin-top:10px;border:0;border-radius:12px;background:var(--bg);color:var(--pri);font:700 15px system-ui,sans-serif;cursor:pointer}
#tkfex .u{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:9px}#tkfex .u>div>span{display:block;font-size:12.5px;color:var(--mut);margin-bottom:3px}
#tkfex .s{display:grid;grid-template-columns:1fr 1fr;padding:3px;border-radius:12px;background:var(--bg)}#tkfex .s button{min-height:38px;padding:0;border:0;border-radius:10px;background:transparent;color:var(--mut);font:600 14.500px system-ui,sans-serif;cursor:pointer}#tkfex .s button.on{background:var(--card);color:var(--ink);font-weight:700;box-shadow:0 1px 4px #0003}
#tkfex button:focus-visible,.tkmb:focus-visible{outline:3px solid var(--acc);outline-offset:1px}`;
  document.head.appendChild(s);
}
/* pone los campos dentro de la ventana de edición; devuelve {leer()} → texto del error o '' (y deja los datos en .k y .mad) */
function formulario(caja,m,otros){
  estilo();const x=JSON.parse(JSON.stringify(m.mad||{})),arb=m.k==='ARB';let pref={};try{pref=JSON.parse(localStorage.getItem('tkabi-mad-u')||'{}')||{}}catch(e){}
  const U={t:unid(x.ut||pref.t,'t'),p:unid(x.up||pref.p,'p')},DIM={t:['a','b'],p:['g','a']},fac=(s,c)=>c==='l'?FLA[U[s].l]:FD[s][U[s].d];
  /* en pantalla, cada fila va en la unidad elegida; canon() la pasa a la unidad en que se guarda */
  const F={},carga=(l,s)=>(Array.isArray(l)?l:[]).map(t=>{const o={...t};DIM[s].concat('l').forEach(c=>{o[c]=val(conv(t[c],fac(s,c))||'')});if(s==='t'&&o.b===o.a)o.b='';return o});
  F.t=carga(x.tz,'t');F.p=arb?[]:carga(x.pz,'p');if(arb&&x.ff==null)x.ff=FF;
  const canon=(t,s)=>{const o={n:t.n};DIM[s].concat('l').forEach(c=>{o[c]=+(num(t[c])*fac(s,c)).toFixed(5)});return o};
  const NOM={t:'troza',p:'pieza'},May={t:'Troza ',p:'Pieza '};
  const usadas=[...new Set((otros||[]).flatMap(o=>o.mad?[o.mad.esp].concat((o.mad.tz||[]).concat(o.mad.pz||[]).map(t=>t.esp)):[]).filter(Boolean))];
  const lista='<datalist id="tkesp">'+[...new Set(usadas.concat(ESPS))].map(e=>'<option value="'+esc(e)+'">').join('')+'</datalist>';
  const C=(q,t,v,o)=>'<div><label for="mx_'+q+'">'+t+'</label><input type="text" id="mx_'+q+'" data-q="'+q+'" value="'+esc(typeof v==='number'?val(v):v||'')+'" autocomplete="off" '+(o||'inputmode="decimal" maxlength="8"')+'></div>';
  const TX='maxlength="40" list="tkesp"',ID='maxlength="20"';
  const uni=(s,c,t,l)=>'<div><span>'+t+'</span><div class="s" role="group" aria-label="Unidad: '+t+'">'+l.map(o=>'<button type="button" data-z="u" data-s="'+s+'" data-c="'+c+'" data-v="'+o[0]+'"'+(U[s][c]===o[0]?' class="on"':'')+' aria-pressed="'+(U[s][c]===o[0])+'">'+o[1]+'</button>').join('')+'</div></div>';
  function seccion(s){
    const l=F[s],p=s==='p',d=' ('+U[s].d+')',la='Largo ('+(U[s].l==='m'?'m':'varas')+')';
    return(arb?'<h4>Trozas medidas (opcional)</h4><p class="y">Si las agrega, el volumen del árbol se calcula con ellas y no con la estimación.</p>':'<h4>'+(p?'Madera aserrada':'Madera en troza')+'</h4>')
      +(l.length?'<div class="u">'+uni(s,'d',p?'Grueso y ancho':'Diámetros',[['cm','cm'],['pulg','pulgadas']])+uni(s,'l','Largo',[['m','metros'],['vara','varas']])+'</div>'+(U[s].l==='vara'?'<p class="y">1 vara = '+val(VARA)+' m.</p>':'')+(p?'':'<p class="y">Fórmula de Smalian, con el diámetro de cada extremo. Si solo tiene uno, deje el segundo vacío.</p>'):'')
      +l.map((t,i)=>{const q=s+'.'+i+'.';return'<div class="t" data-s="'+s+'" data-i="'+i+'"><div class="c"><b></b><button type="button" data-z="q" aria-label="Quitar '+NOM[s]+' '+(i+1)+'">✕</button></div><div class="g">'
        +(p?C(q+'g','Grueso'+d,t.g)+C(q+'a','Ancho'+d,t.a):C(q+'a','Diámetro 1'+d,t.a)+C(q+'b','Diámetro 2'+d,t.b))+C(q+'l',la,t.l)+C(q+'n','Cantidad',t.n||1,'inputmode="numeric" maxlength="5"')+'</div>'
        +(arb?'':'<div class="g d">'+C(q+'esp','Especie',t.esp,TX)+C(q+'id','N.º de árbol',t.id,ID)+'</div>')+'</div>'}).join('')
      +'<button type="button" class="a" data-z="mas" data-s="'+s+'">'+(p?'+ Agregar pieza aserrada':'+ Agregar troza')+'</button>';
  }
  function pinta(){
    caja.innerHTML=lista+(arb?'<div class="g d">'+C('esp','Especie',x.esp,TX)+C('id','N.º de árbol',x.id,ID)+'</div><div class="g">'+C('d','Diámetro (cm)',x.d)+C('hc','hc (m)',x.hc)+C('ht','ht (m)',x.ht)+C('ff','Factor de forma',x.ff)+'</div><p class="y" style="margin-top:7px">hc: altura comercial. ht: altura total. Factor: de 0 a 1.</p>':'')
      +'<div class="r" role="status"></div>'+seccion('t')+(arb?'':seccion('p'));
    cuenta();
  }
  function cuenta(){
    const c=calc({k:m.k,mad:Object.assign({},x,{tz:F.t.map(t=>canon(t,'t')),pz:F.p.map(t=>canon(t,'p'))})});
    caja.querySelectorAll('.t').forEach((d,i)=>{const q=c.fil[i];d.querySelector('b').textContent=May[d.dataset.s]+(+d.dataset.i+1)+(q.v?': '+ambos(q.v,q.p):'')});
    const de=[c.tro.v?troza(c.tro.n)+(c.ase.v?': '+ambos(c.tro.v,c.tro.p):''):'',c.ase.v?pieza(c.ase.n)+(c.ase.n===1?' aserrada':' aserradas')+(c.tro.v?': '+ambos(c.ase.v,c.ase.p):''):''].filter(Boolean);
    caja.querySelector('.r').innerHTML=c.v?'<b>'+ambos(c.v,c.pmt)+'</b>'+(arb?(c.med?'Suma de '+troza(c.tro.n)+(c.pie?'. Estimado en pie: '+ambos(c.pie,c.pie*PMT_T):''):'Estimado en pie: área del diámetro × hc × factor de forma'):de.join('<br>'))
      :arb?'Escriba el diámetro y la altura comercial para calcular el volumen.':F.t.length||F.p.length?'Escriba las medidas para calcular el volumen.':'Agregue trozas, piezas aserradas o las dos, si en el sitio hay de ambas.';
  }
  caja.oninput=e=>{const q=e.target.dataset.q;if(!q)return;const p=q.split('.'),o=p.length>1?F[p[0]][+p[1]]:x,n=p[p.length-1],v=e.target.value;o[n]=n==='esp'||n==='id'?v.slice(0,40):v;cuenta()};
  caja.onclick=e=>{
    const b=e.target.closest('[data-z]');if(!b)return;const z=b.dataset.z;
    if(z==='mas'){
      const s=b.dataset.s,l=F[s],u=l[l.length-1],w=u||F[s==='t'?'p':'t'].slice(-1)[0]||{};
      l.push(Object.assign({n:1},u&&u.l?{l:u.l}:{},!arb&&w.esp?{esp:w.esp}:{},!arb&&w.id?{id:w.id}:{}));pinta();
      const i=document.getElementById('mx_'+s+'.'+(l.length-1)+'.'+DIM[s][0]);if(i)i.focus();
    }else if(z==='q'){
      const w=b.closest('.t'),s=w.dataset.s,i=+w.dataset.i,t=F[s][i];if((t.a||t.l||t.g)&&!confirm('¿Quitar la '+NOM[s]+' '+(i+1)+'?'))return;F[s].splice(i,1);pinta();
    }else if(z==='u'){ /* al cambiar de unidad, lo ya escrito se convierte: la madera sigue midiendo lo mismo */
      const{s,c,v}=b.dataset;if(U[s][c]===v)return;const cs=c==='l'?['l']:DIM[s],a=fac(s,cs[0]);U[s][c]=v;const n=fac(s,cs[0]);
      F[s].forEach(t=>cs.forEach(q=>{if(num(t[q]))t[q]=val(conv(num(t[q])*a,n))}));pinta();
    }
  };
  /* Enter pasa al siguiente campo en vez de guardar a medias */
  caja.onkeydown=e=>{if(e.key!=='Enter'||!e.target.dataset.q)return;e.preventDefault();const l=[...caja.querySelectorAll('input')],i=l[l.indexOf(e.target)+1];if(i)i.focus();else e.target.blur()};
  pinta();
  const mal=(v,mx,k)=>String(v==null?'':v).trim()!==''&&!(num(v)>0&&num(v)*(k||1)<=mx&&/^\s*\d*[.,]?\d+\s*$|^\s*\d+[.,]?\s*$/.test(String(v)));
  const R={k:m.k,mad:null,leer(){
    const S={t:[],p:[]};
    for(const s of['t','p'])for(let i=0;i<F[s].length;i++){
      const t=F[s][i],p=s==='p',q=DIM[s].concat('l'),nt=(p?'Pieza aserrada ':'Troza ')+(i+1);if(q.every(c=>!String(t[c]==null?'':t[c]).trim()))continue;
      for(const c of q)if(mal(t[c],c==='l'||p?60:500,fac(s,c)))return nt+': revise '+({g:'el grueso',b:'el diámetro 2',l:'el largo',a:p?'el ancho':'el diámetro 1'})[c]+'.';
      if(!p&&!num(t.a)&&num(t.b)){t.a=t.b;t.b=''}
      if(!num(t.a)||!num(t.l)||(p&&!num(t.g)))return nt+': falta '+(p&&!num(t.g)?'el grueso':!num(t.a)?(p?'el ancho':'el diámetro'):'el largo')+'.';
      const n=Math.round(num(t.n)||1);if(String(t.n||'').trim()&&!(num(t.n)>=1&&n<=99999))return nt+': revise la cantidad.';
      const esp=String(t.esp||'').trim();if(!arb&&!esp)return nt+': escriba la especie.';
      const o=canon(t,s);o.n=n;if(!p&&!o.b)o.b=o.a;if(!arb){o.esp=esp;const id=String(t.id||'').trim();if(id)o.id=id}S[s].push(o);
    }
    const uso={};if(S.t.length)uso.ut={...U.t};if(S.p.length)uso.up={...U.p};
    if(arb){
      for(const c of[['d','el diámetro',1000],['hc','la altura comercial',120],['ht','la altura total',120]])if(mal(x[c[0]],c[2]))return'Revise '+c[1]+'.';
      if(mal(x.ff,1))return'El factor de forma va de 0 a 1, por ejemplo 0,7.';
      if(num(x.ht)&&num(x.hc)>num(x.ht))return'La altura comercial no puede ser mayor que la altura total.';
      const o={ff:num(x.ff)||FF,tz:S.t,...uso};['d','hc','ht'].forEach(c=>{if(num(x[c]))o[c]=num(x[c])});['esp','id'].forEach(c=>{const s=String(x[c]||'').trim();if(s)o[c]=s});R.mad=o;
    }else{
      if(!S.t.length&&!S.p.length)return'Agregue al menos una troza o una pieza con sus medidas.';
      R.mad={...(S.t.length?{tz:S.t}:{}),...(S.p.length?{pz:S.p}:{}),...uso};R.k=S.t.length&&S.p.length?'MTA':S.p.length?'MAS':'MAD';
    }
    try{localStorage.setItem('tkabi-mad-u',JSON.stringify({t:S.t.length?U.t:pref.t,p:S.p.length?U.p:pref.p}))}catch(e){}
    return'';
  }};
  return R;
}
window.TKMAD={es,calc,etiq,texto,des,datos,html,resumen,sumar,csv,formulario,PMT_T,PMT_A};
})();
