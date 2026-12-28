/* Tkabi · árboles y madera: medidas, volumen (m³) y pulgadas madereras ticas (PMT). Lo usan el mapa y el visor.
   Árbol (ARB): m.mad={id,esp,d,hc,ht,ff,tz:[{a,b,l,n}]}. Madera en troza (MAD) o aserrada (MAS): m.mad={tz:[{a,b,l,n,esp,id}],pz:[{g,a,l,n,esp,id}]}.
   Diámetros en cm; grueso y ancho en pulgadas; largos y alturas en m; n = cantidad de piezas iguales. */
(function(){
'use strict';
if(window.TKMAD)return;
const PMT_T=362,PMT_A=462,FF=.7,PULG=.0254; /* PMT por m³ en troza y aserrada (valores aproximados usados en Costa Rica) */
const ESPS=['Almendro','Caoba','Cedro amargo','Cenízaro','Ciprés','Cocobolo','Espavel','Eucalipto','Gallinazo','Guanacaste','Guapinol','Laurel','Melina','Pino','Pochote','Roble de sabana','Ron ron','Teca'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=v=>{const n=typeof v==='number'?v:parseFloat(String(v==null?'':v).trim().replace(',','.'));return isFinite(n)&&n>0?n:0};
const f=(n,d)=>{const p=n.toFixed(d).split('.');return p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0')+(p[1]?','+p[1]:'')};
const val=v=>v===0||v?String(v).replace('.',','):'';
const es=k=>k==='ARB'||k==='MAD'||k==='MAS';
/* área del círculo en m², con el diámetro en cm */
const circ=d=>Math.PI/4*Math.pow(d/100,2);
/* Smalian: promedio de las áreas de los dos extremos por el largo. Con un solo diámetro la troza se toma como un cilindro. */
const vTroza=t=>{const a=num(t.a),b=num(t.b)||a;return(circ(a)+circ(b))/2*num(t.l)*(num(t.n)||1)};
const vPieza=p=>num(p.g)*PULG*num(p.a)*PULG*num(p.l)*(num(p.n)||1);
const vPie=x=>circ(num(x.d))*num(x.hc)*Math.min(1,num(x.ff)||FF);
/* volumen que cuenta de cada punto: en un árbol, las trozas medidas si las hay; si no, la estimación en pie */
function calc(m){
  const x=m.mad||{},tz=Array.isArray(x.tz)?x.tz:[],pz=Array.isArray(x.pz)?x.pz:[],as=m.k==='MAS',l=as?pz:tz,ft=as?PMT_A:PMT_T;
  const fil=l.map(t=>({t,v:as?vPieza(t):vTroza(t)})),suma=fil.reduce((s,q)=>s+q.v,0),pie=m.k==='ARB'?vPie(x):0;
  const v=m.k==='ARB'&&!suma?pie:suma;return{v,pmt:v*ft,ft,fil,suma,pie,n:l.reduce((s,t)=>s+(num(t.n)||1),0),as,med:suma>0};
}
const vol=v=>f(v,3)+' m³',pm=v=>f(v,0)+' PMT',ambos=(v,ft)=>vol(v)+' · '+pm(v*ft);
const pieza=n=>n+(n===1?' pieza':' piezas'),troza=n=>n+(n===1?' troza':' trozas');
const cid=s=>String(s==null?'':s).trim().toLowerCase().replace(/^0+(?=\d)/,'');
/* rótulo corto del punto cuando no tiene nombre */
const etiq=m=>{if(!es(m.k)||!m.mad)return'';if(m.k==='ARB')return m.mad.id?'N.º '+m.mad.id:(m.mad.esp||'');const c=calc(m);return c.v?f(c.v,2)+' m³':''};
const med=(t,as)=>as?val(t.g)+' × '+val(t.a)+' pulg × '+val(t.l)+' m':(num(t.b)&&num(t.b)!==num(t.a)?val(t.a)+' / ':'')+val(num(t.b)&&num(t.b)!==num(t.a)?t.b:t.a)+' cm × '+val(t.l)+' m';
/* detalle en texto, para las descargas */
function texto(m){
  if(!es(m.k)||!m.mad)return'';const x=m.mad,c=calc(m),o=[];
  if(m.k==='ARB'){
    o.push([x.esp&&'Especie: '+x.esp,x.id&&'Árbol N.º '+x.id].filter(Boolean).join(' · '),[num(x.d)&&'Diámetro '+val(x.d)+' cm',num(x.hc)&&'altura comercial '+val(x.hc)+' m',num(x.ht)&&'altura total '+val(x.ht)+' m'].filter(Boolean).join(', '));
    if(c.pie)o.push('Estimado en pie (factor '+val(num(x.ff)||FF)+'): '+ambos(c.pie,PMT_T));
  }
  c.fil.forEach((q,i)=>o.push((c.as?'Pieza ':'Troza ')+(i+1)+': '+med(q.t,c.as)+(num(q.t.n)>1?' × '+q.t.n:'')+' = '+vol(q.v)+([q.t.esp,q.t.id&&'árbol N.º '+q.t.id].filter(Boolean).map(s=>', '+s).join(''))));
  if(c.med)o.push('Total: '+ambos(c.v,c.ft));return o.filter(Boolean).join('\n');
}
const des=m=>[m.des||'',texto(m)].filter(Boolean).join('\n');
const especies=m=>{const x=m.mad||{};return m.k==='ARB'?(x.esp||''):[...new Set(calc(m).fil.map(q=>q.t.esp).filter(Boolean))].join(', ')};
const datos=m=>{if(!es(m.k)||!m.mad)return null;const c=calc(m);return{esp:especies(m),v:Math.round(c.v*1e4)/1e4,pmt:Math.round(c.pmt*10)/10}};
/* detalle para la ventana del punto */
function html(m){
  if(!es(m.k)||!m.mad)return'';estilo();const x=m.mad,c=calc(m),d=[];
  if(m.k==='ARB'){[['Especie',esc(x.esp)],['Árbol N.º',esc(x.id)],['Diámetro',num(x.d)?val(x.d)+' cm':''],['Altura comercial',num(x.hc)?val(x.hc)+' m':''],['Altura total',num(x.ht)?val(x.ht)+' m':''],['Estimado en pie',c.pie?vol(c.pie)+' (factor '+val(num(x.ff)||FF)+')':'']].forEach(q=>{if(q[1])d.push('<tr><td>'+q[0]+'</td><td>'+q[1]+'</td></tr>')})}
  const l=c.fil.map(q=>'<tr><td>'+esc(med(q.t,c.as))+(num(q.t.n)>1?' <b>×'+num(q.t.n)+'</b>':'')+(q.t.esp||q.t.id?'<small>'+esc([q.t.esp,q.t.id&&'árbol N.º '+q.t.id].filter(Boolean).join(', '))+'</small>':'')+'</td><td>'+vol(q.v)+'</td></tr>').join('');
  return'<div class="tkmd">'+(d.length?'<table>'+d.join('')+'</table>':'')+(l?'<div class="ls"><table>'+l+'</table></div>':'')+(c.v?'<p>'+ambos(c.v,c.ft)+'</p>':'')+'</div>';
}
/* ---------- sumatoria ---------- */
function sumar(marks){
  const l=marks.filter(m=>es(m.k)&&m.mad),R={arb:{n:0,v:0,p:0},tro:{n:0,v:0,p:0},ase:{n:0,v:0,p:0},esp:{},rep:0,v:0,p:0,l:[]};
  /* si la madera de un árbol ya se apuntó con su número, ese árbol no se suma otra vez */
  const ya=new Set();l.forEach(m=>{if(m.k!=='ARB')calc(m).fil.forEach(q=>{if(q.v&&cid(q.t.id))ya.add(cid(q.t.id))})});
  const E=(e,v,p)=>{const k=String(e||'').trim()||'Sin especie',c=k.toLowerCase(),o=R.esp[c]||(R.esp[c]={nom:k,v:0,p:0});o.v+=v;o.p+=p};
  l.forEach(m=>{
    const c=calc(m),dup=m.k==='ARB'&&!!cid(m.mad.id)&&ya.has(cid(m.mad.id)),g=m.k==='ARB'?R.arb:m.k==='MAD'?R.tro:R.ase;
    g.n+=m.k==='ARB'?1:c.n;g.v+=c.v;g.p+=c.pmt;R.l.push({m,c,dup});if(dup){R.rep++;return}
    R.v+=c.v;R.p+=c.pmt;if(m.k==='ARB')E(m.mad.esp,c.v,c.pmt);else c.fil.forEach(q=>E(q.t.esp,q.v,q.v*c.ft));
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
    c.fil.forEach(q=>o.push([m.k==='ARB'?'Troza de árbol':c.as?'Aserrada':'Troza',nom,t(m.k==='ARB'?x.esp:q.t.esp),t(m.k==='ARB'?x.id:q.t.id),String(num(q.t.n)||1),c.as?'':n(num(q.t.a),2),c.as?'':n(num(q.t.b)||num(q.t.a),2),c.as?n(num(q.t.g),2):'',c.as?n(num(q.t.a),2):'',n(num(q.t.l),2),'','','',n(q.v,4),n(q.v*c.ft,1),si].concat(fin).join(';')));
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
.tkmd small{display:block;opacity:.75;font-size:12px}.tkmd .ls{max-height:150px;overflow:auto}.tkmd p{margin:7px 0 0;font-weight:700;font-size:14.5px}
.tkmd.gr{font-size:15px}.tkmd.gr td,.tkmd.gr th{padding:7px 0;border-color:var(--line)}.tkmd.gr th{color:var(--mut);font-size:13px}.tkmd.gr tfoot td{font-weight:700;border-bottom:0;border-top:2px solid var(--ink)}.tkmd.gr table+table,.tkmd.gr .n+table{margin-top:12px}.tkmd.gr .n{font-weight:400;font-size:13px;line-height:1.4;color:var(--mut)}
.tkmb{width:100%;min-height:48px;margin:6px 0 4px;font:700 15px system-ui,sans-serif;border-radius:12px;border:0;background:var(--bg);color:var(--pri);cursor:pointer}
#tkfex .g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#tkfex .g.d{grid-template-columns:1.5fr 1fr}
#tkfex .g>div{min-width:0;display:flex;flex-direction:column;justify-content:flex-end}dialog#tkf #tkfex .g label{margin:8px 0 3px;font-size:12.5px;line-height:1.2;display:flex;align-items:flex-end;min-height:30px}dialog#tkf #tkfex .g.d label{min-height:0}
dialog#tkf #tkfex input{padding:8px;min-width:0}
#tkfex .r{margin:12px 0 0;padding:11px 13px;border-radius:12px;background:var(--sel,#dff0e5);font-size:14px;line-height:1.4}#tkfex .r b{display:block;font-size:18px;line-height:1.3;font-variant-numeric:tabular-nums}
#tkfex h4{margin:16px 0 0;font:700 15px system-ui,sans-serif}#tkfex .y{margin:3px 0 0;font-size:13px;line-height:1.4;color:var(--mut)}
#tkfex .t{margin:10px 0 0;padding:4px 11px 11px;border:1.5px solid var(--line);border-radius:13px}
#tkfex .c{display:flex;align-items:center;gap:8px;min-height:40px}#tkfex .c b{flex:1;font-size:14px;font-variant-numeric:tabular-nums}#tkfex .c button{flex:none;width:40px;height:40px;margin-right:-7px;border:0;border-radius:50%;background:transparent;color:#c92a2a;font:700 16px system-ui;cursor:pointer}
#tkfex .a{width:100%;min-height:46px;margin-top:10px;border:0;border-radius:12px;background:var(--bg);color:var(--pri);font:700 15px system-ui,sans-serif;cursor:pointer}
#tkfex .s{display:grid;grid-template-columns:1fr 1fr;margin-top:12px;padding:3px;border-radius:12px;background:var(--bg)}#tkfex .s button{min-height:42px;border:0;border-radius:10px;background:transparent;color:var(--mut);font:600 15px system-ui,sans-serif;cursor:pointer}#tkfex .s button.on{background:var(--card);color:var(--ink);font-weight:700;box-shadow:0 1px 4px #0003}
#tkfex button:focus-visible,.tkmb:focus-visible{outline:3px solid var(--acc);outline-offset:1px}`;
  document.head.appendChild(s);
}
/* pone los campos dentro de la ventana de edición; devuelve {leer()} → texto del error o '' (y deja los datos en .k y .mad) */
function formulario(caja,m,otros){
  estilo();const x=JSON.parse(JSON.stringify(m.mad||{}));let k=m.k;const arb=k==='ARB';x.tz=(x.tz||[]).map(t=>({...t}));x.pz=(x.pz||[]).map(t=>({...t}));if(arb&&x.ff==null)x.ff=FF;
  const L=()=>k==='MAS'?x.pz:x.tz;if(!arb&&!L().length)L().push({n:1});
  const usadas=[...new Set((otros||[]).flatMap(o=>o.mad?[o.mad.esp].concat((o.mad.tz||[]).concat(o.mad.pz||[]).map(t=>t.esp)):[]).filter(Boolean))];
  const lista='<datalist id="tkesp">'+[...new Set(usadas.concat(ESPS))].map(e=>'<option value="'+esc(e)+'">').join('')+'</datalist>';
  const C=(q,t,v,o)=>'<div><label for="mx_'+q+'">'+t+'</label><input type="text" id="mx_'+q+'" data-q="'+q+'" value="'+esc(typeof v==='number'?val(v):v||'')+'" autocomplete="off" '+(o||'inputmode="decimal" maxlength="8"')+'></div>';
  const TX='maxlength="40" list="tkesp"',ID='maxlength="20"';
  const filas=()=>L().map((t,i)=>'<div class="t" data-i="'+i+'"><div class="c"><b></b><button type="button" data-z="q" aria-label="Quitar '+(k==='MAS'?'pieza ':'troza ')+(i+1)+'">✕</button></div><div class="g">'
    +(k==='MAS'?C(i+'.g','Grueso (pulg)',t.g)+C(i+'.a','Ancho (pulg)',t.a):C(i+'.a','Diámetro 1 (cm)',t.a)+C(i+'.b','Diámetro 2 (cm)',t.b))+C(i+'.l','Largo (m)',t.l)+C(i+'.n','Cantidad',t.n||1,'inputmode="numeric" maxlength="5"')+'</div>'
    +(arb?'':'<div class="g d">'+C(i+'.esp','Especie',t.esp,TX)+C(i+'.id','N.º de árbol',t.id,ID)+'</div>')+'</div>').join('');
  function pinta(){
    caja.innerHTML=lista+(arb?'<div class="g d">'+C('esp','Especie',x.esp,TX)+C('id','N.º de árbol',x.id,ID)+'</div><div class="g">'+C('d','Diámetro (cm)',x.d)+C('hc','hc (m)',x.hc)+C('ht','ht (m)',x.ht)+C('ff','Factor de forma',x.ff)+'</div><p class="y" style="margin-top:7px">hc: altura comercial. ht: altura total. Factor: de 0 a 1.</p>'
      :'<div class="s" role="group" aria-label="Tipo de madera"><button type="button" data-z="MAD"'+(k==='MAD'?' class="on"':'')+' aria-pressed="'+(k==='MAD')+'">En troza</button><button type="button" data-z="MAS"'+(k==='MAS'?' class="on"':'')+' aria-pressed="'+(k==='MAS')+'">Aserrada</button></div>')
      +'<div class="r" role="status"></div>'+(arb?'<h4>Trozas medidas (opcional)</h4><p class="y">Si las agrega, el volumen del árbol se calcula con ellas y no con la estimación.</p>':'')
      +(k!=='MAS'&&L().length?'<p class="y">Fórmula de Smalian, con el diámetro de cada extremo. Si solo tiene uno, deje el segundo vacío.</p>':'')
      +filas()+'<button type="button" class="a" data-z="mas">'+(k==='MAS'?'+ Agregar pieza':'+ Agregar troza')+'</button>';
    cuenta();
  }
  function cuenta(){
    const c=calc({k,mad:x});caja.querySelectorAll('.t').forEach((d,i)=>{const v=c.fil[i].v;d.querySelector('b').textContent=(k==='MAS'?'Pieza ':'Troza ')+(i+1)+(v?': '+ambos(v,c.ft):'')});
    caja.querySelector('.r').innerHTML=c.v?'<b>'+ambos(c.v,c.ft)+'</b>'+(arb?(c.med?'Suma de '+troza(c.n)+(c.pie?'. Estimado en pie: '+ambos(c.pie,PMT_T):''):'Estimado en pie: área del diámetro × hc × factor de forma'):'Suma de '+(k==='MAS'?pieza(c.n):troza(c.n))):arb?'Escriba el diámetro y la altura comercial para calcular el volumen.':'Escriba las medidas para calcular el volumen.';
  }
  caja.oninput=e=>{const q=e.target.dataset.q;if(!q)return;const p=q.split('.'),o=p.length>1?L()[+p[0]]:x,n=p[p.length-1],v=e.target.value;o[n]=n==='esp'||n==='id'?v.slice(0,40):v;cuenta()};
  caja.onclick=e=>{
    const b=e.target.closest('[data-z]');if(!b)return;const z=b.dataset.z;
    if(z==='mas'){const u=L()[L().length-1]||{};L().push(Object.assign({n:1},u.l?{l:u.l}:{},!arb&&u.esp?{esp:u.esp}:{},!arb&&u.id?{id:u.id}:{}));pinta();const i=document.getElementById('mx_'+(L().length-1)+'.'+(k==='MAS'?'g':'a'));if(i)i.focus()}
    else if(z==='q'){const i=+b.closest('.t').dataset.i,t=L()[i];if((t.a||t.l||t.g)&&!confirm('¿Quitar '+(k==='MAS'?'la pieza ':'la troza ')+(i+1)+'?'))return;L().splice(i,1);pinta()}
    else if(z!==k){k=z;if(!L().length)L().push({n:1});pinta()}
  };
  /* Enter pasa al siguiente campo en vez de guardar a medias */
  caja.onkeydown=e=>{if(e.key!=='Enter'||!e.target.dataset.q)return;e.preventDefault();const l=[...caja.querySelectorAll('input')],i=l[l.indexOf(e.target)+1];if(i)i.focus();else e.target.blur()};
  pinta();
  const R={k,mad:null,leer(){
    const mal=(v,mx)=>String(v==null?'':v).trim()!==''&&!(num(v)>0&&num(v)<=mx&&/^\s*\d*[.,]?\d+\s*$|^\s*\d+[.,]?\s*$/.test(String(v)));
    const as=k==='MAS',nt=as?'Pieza ':'Troza ',l=[];
    for(let i=0;i<L().length;i++){
      const t=L()[i],q=as?['g','a','l']:['a','b','l'];if(q.every(c=>!String(t[c]==null?'':t[c]).trim()))continue;
      for(const c of q)if(mal(t[c],c==='l'?60:as?60:500))return nt+(i+1)+': revise '+({g:'el grueso',b:'el diámetro 2',l:'el largo',a:as?'el ancho':'el diámetro 1'})[c]+'.';
      if(!as&&!num(t.a)&&num(t.b)){t.a=t.b;t.b=''}
      if(!num(t.a)||!num(t.l)||(as&&!num(t.g)))return nt+(i+1)+': falta '+(as&&!num(t.g)?'el grueso':!num(t.a)?(as?'el ancho':'el diámetro'):'el largo')+'.';
      const n=Math.round(num(t.n)||1);if(String(t.n||'').trim()&&!(num(t.n)>=1&&n<=99999))return nt+(i+1)+': revise la cantidad.';
      const esp=String(t.esp||'').trim();if(!arb&&!esp)return nt+(i+1)+': escriba la especie.';
      const o=as?{g:num(t.g),a:num(t.a),l:num(t.l),n}:{a:num(t.a),b:num(t.b)||num(t.a),l:num(t.l),n};if(!arb){o.esp=esp;const id=String(t.id||'').trim();if(id)o.id=id}l.push(o);
    }
    if(arb){
      for(const c of[['d','el diámetro',1000],['hc','la altura comercial',120],['ht','la altura total',120]])if(mal(x[c[0]],c[2]))return'Revise '+c[1]+'.';
      if(mal(x.ff,1))return'El factor de forma va de 0 a 1, por ejemplo 0,7.';
      if(num(x.ht)&&num(x.hc)>num(x.ht))return'La altura comercial no puede ser mayor que la altura total.';
      const o={ff:num(x.ff)||FF,tz:l};['d','hc','ht'].forEach(c=>{if(num(x[c]))o[c]=num(x[c])});['esp','id'].forEach(c=>{const s=String(x[c]||'').trim();if(s)o[c]=s});R.mad=o;
    }else{
      if(!l.length)return'Agregue al menos una '+(as?'pieza':'troza')+' con sus medidas.';
      R.mad=as?{pz:l}:{tz:l};
    }
    R.k=k;return'';
  }};
  return R;
}
window.TKMAD={es,calc,etiq,texto,des,datos,html,resumen,sumar,csv,formulario,PMT_T,PMT_A};
})();
