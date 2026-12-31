/* Tkabi App · puente entre la web y Android. Solo se incluye en la app instalada. */
(function () {
  if (window.TKNativo) return;
  var INICIO = '/Tkabi-App/';
  function N() { return window.Capacitor.Plugins.TkabiNativo; }

  /* ---------- track: lo graba un servicio de Android; aquí se leen los puntos ya guardados ---------- */
  var S = null, MARCA = 'tkabi-track-nativo', POS = {};
  function procesar(txt) {
    var l = txt.split('\n').filter(Boolean).map(function (x) { return x.split(',').map(Number); })
      .filter(function (p) { return p.length === 4 && p.every(isFinite) && p[2] > S.desde; });
    if (!l.length) return false;
    try {
      l.forEach(function (p, i) {
        window.TKLOTE = i < l.length - 1;
        S.desde = p[2];
        S.pos({ coords: { latitude: p[0], longitude: p[1], accuracy: p[3] }, timestamp: p[2] });
      });
    } finally { window.TKLOTE = false; }
    return l.length > 1;
  }
  function leer() {
    var s = S;
    if (!s || s.leyendo || !s.listo) return Promise.resolve();
    s.leyendo = true;
    var varios = false;
    function parte() {
      return N().trackLeer({ id: s.id, pos: POS[s.id] || 0 }).then(function (r) {
        if (S !== s) return;
        POS[s.id] = r.pos;
        if (r.puntos && procesar(r.puntos)) varios = true;
        if (r.puntos) return parte();
        if (varios) s.fin();
        if (!r.gps && !s.avisado) { s.avisado = true; s.error('El GPS está apagado. Actívelo para seguir grabando el track.'); }
        if (r.gps) s.avisado = false;
        if (!r.activo && document.visibilityState === 'visible') return N().trackIniciar({ id: s.id });
      });
    }
    return parte().catch(function () {}).then(function () { s.leyendo = false; });
  }
  function bateria() {
    try { if (localStorage.getItem('tkabi-bateria') === '1') return; localStorage.setItem('tkabi-bateria', '1'); } catch (e) { return; }
    setTimeout(function () {
      if (confirm('Para que el teléfono no detenga el track con la pantalla bloqueada, ponga la batería de Tkabi App en «Sin restricciones».\n\n¿Abrir los ajustes de la app? El track sigue grabando.')) N().abrirAjustes();
    }, 1500);
  }
  function seguir(t, pos, error, fin) {
    parar();
    var u = t.pts[t.pts.length - 1];
    var s = S = { id: t.id, pos: pos, error: error, fin: fin, desde: u ? u[2] : t.t0 - 5000, listo: false };
    s.reloj = setInterval(function () { if (document.visibilityState === 'visible') leer(); }, 2000);
    N().trackIniciar({ id: t.id }).then(function (r) {
      if (S !== s) return;
      s.listo = true; leer();
      if (r && r.optimizada) bateria();
    }).catch(function (e) { if (S === s) error((e && e.message) || 'No se pudo iniciar la grabación del track.'); });
    return MARCA;
  }
  function parar() {
    if (!S) return;
    clearInterval(S.reloj); S = null;
  }
  var cw = Geolocation.prototype.clearWatch;
  Geolocation.prototype.clearWatch = function (id) {
    if (id !== MARCA) return cw.call(this, id);
    if (S) { parar(); N().trackDetener(); }
  };

  /* ---------- archivos: guardar en Descargas y compartir ---------- */
  function b64(blob) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { no(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function pasar(blob, nombre) {
    var PARTE = 768 * 1024;
    return N().archivoCrear({ nombre: nombre }).then(function (r) {
      function sig(i) {
        if (i >= blob.size) return r.ref;
        return b64(blob.slice(i, i + PARTE)).then(function (d) { return N().archivoAgregar({ ref: r.ref, datos: d }); }).then(function () { return sig(i + PARTE); });
      }
      return sig(0);
    });
  }
  function fallo(e) { alert('No se pudo guardar el archivo. ' + ((e && e.message) || '')); }
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) {
      var nom = this.download || 'archivo';
      fetch(this.href).then(function (r) { return r.blob(); }).then(function (b) {
        return pasar(b, nom).then(function (ref) { return N().archivoGuardar({ ref: ref, tipo: b.type || 'application/octet-stream' }); });
      }).catch(fallo);
      return;
    }
    HTMLElement.prototype.click.call(this);
  };
  navigator.canShare = function (d) { return !!(d && ((d.files && d.files.length) || d.url || d.text)); };
  navigator.share = function (d) {
    var refs = [];
    return (d.files ? Array.from(d.files) : []).reduce(function (p, f) {
      return p.then(function () { return pasar(f, f.name); }).then(function (r) { refs.push(r); });
    }, Promise.resolve()).then(function () {
      return N().compartir({ refs: refs, titulo: d.title || '', texto: [d.text, d.url].filter(Boolean).join('\n') });
    }).then(function () {});
  };

  /* ---------- PDF: ventana de impresión de Android («Guardar como PDF») ---------- */
  window.print = function () {
    N().imprimir({ titulo: document.title }).catch(function () { alert('No se pudo preparar el PDF en este teléfono.'); })
      .then(function () { dispatchEvent(new Event('afterprint')); });
  };

  /* ---------- lector de QR (el componente web de Android no trae uno) ---------- */
  if (!window.BarcodeDetector) {
    var qr = null;
    var cargarQR = function () {
      return qr || (qr = new Promise(function (ok, no) {
        var s = document.createElement('script'); s.src = INICIO + 'nativo/jsQR.js';
        s.onload = ok; s.onerror = function () { qr = null; no(new Error('qr')); }; document.head.appendChild(s);
      }));
    };
    window.BarcodeDetector = function () { this.c = document.createElement('canvas'); };
    window.BarcodeDetector.prototype.detect = function (v) {
      var c = this.c;
      return cargarQR().then(function () {
        var w = v.videoWidth || v.width, h = v.videoHeight || v.height;
        if (!w || !h) return [];
        var k = Math.min(1, 800 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k);
        var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, c.width, c.height);
        var r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        return r && r.data ? [{ rawValue: r.data, format: 'qr_code' }] : [];
      });
    };
  }

  /* ---------- botón Atrás: cierra la ventana abierta; si no hay, vuelve al menú; en el menú, minimiza ---------- */
  function atras() {
    var d = Array.from(document.querySelectorAll('dialog[open]')).pop();
    if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) d.close(); return true; }
    if (window.TKNOD && TKNOD.cerrar()) return true;
    if (window.TKUBI && TKUBI.cerrar()) return true;
    if (window.TKGEO && TKGEO.cerrar()) return true;
    if (window.TKCAR && TKCAR.cerrar && TKCAR.cerrar()) return true;
    var tk = document.getElementById('tkt');
    if (tk && !tk.hidden) { tk.hidden = true; return true; }
    var sh = document.getElementById('sheet');
    if (sh && !sh.hidden) { sh.hidden = true; return true; }
    if (location.pathname !== INICIO && location.pathname !== INICIO + 'index.html') { location.href = (window.TKP && TKP.volver) || INICIO + 'index.html'; return true; }
    var h = location.hash;
    if (h.length > 1) { location.hash = h === '#proyecto' ? 'proyectos' : ''; return true; }
    return false;
  }

  /* ---------- ingreso con Google: Android muestra las cuentas del teléfono ---------- */
  function google() {
    return N().googleEntrar({}).then(function (r) { return r.token; }).catch(function (e) {
      throw e && e.code === 'cancelado' ? Object.assign(new Error('cancelado'), { code: 'auth/cancelled-popup-request' }) : new Error((e && e.message) || 'No se pudo entrar con Google.');
    });
  }

  /* ---------- permiso de Google Drive: Android lo renueva solo mientras la persona no lo quite ---------- */
  function driveToken(inter) {
    return N().driveToken({ interactivo: !!inter }).then(function (r) { return r.token; }).catch(function (e) {
      var c = (e && e.code) || '';
      throw Object.assign(new Error(c === 'sinpermiso' ? '' : (e && e.message) || 'No se pudo conectar con Google Drive.'), { code: c || 'google' });
    });
  }
  function driveOlvidar(t) { return N().driveOlvidar({ token: t }); }

  /* ---------- aviso previo al permiso de ubicación (una vez, al aceptar) ---------- */
  function avisoUbicacion() {
    try { if (localStorage.getItem('tkabi-aviso-gps') === '3') return true; } catch (e) {}
    var ok = confirm('Tkabi App recopila su ubicación para grabar el track (recorrido), incluso cuando la app está cerrada o no se está usando, por ejemplo con la pantalla bloqueada.\n\nSolo ocurre mientras usted graba un track o, si usted lo activa, mientras comparte su ubicación con el responsable de un mapa. El recorrido se guarda en su teléfono. Sale del teléfono solo si usted guarda el proyecto en la nube, o si conecta su Google Drive al Mapa General.\n\n¿Continuar?');
    if (ok) try { localStorage.setItem('tkabi-aviso-gps', '3'); } catch (e) {}
    return ok;
  }

  /* ---------- ubicación para el responsable del mapa: la envía el servicio de Android ---------- */
  function ubic(n) { return function (o) { return N()[n](o || {}).catch(function (e) { throw new Error((e && e.message) || 'No se pudo compartir la ubicación.'); }); }; }

  function guardia(n, m) { return function (o) { return N()[n](o || {}).catch(function (e) { throw new Error((e && e.message) || m); }); }; }
  var MG = 'No se pudo cambiar el modo guardia. Intente de nuevo.', ME = 'No se pudo dejar en espera.';

  window.TKNativo = { ajustesAvisos: function () { return N().ajustesAvisos(); }, guardiaIniciar: guardia('guardiaIniciar', MG), guardiaDetener: guardia('guardiaDetener', MG), guardiaEstado: guardia('guardiaEstado', MG), guardiaOrden: guardia('guardiaOrden', MG), emerEncolar: guardia('emerEncolar', ME), emerEstado: guardia('emerEstado', ME), emerQuitar: guardia('emerQuitar', ME), ubicIniciar: ubic('ubicIniciar'), ubicDetener: ubic('ubicDetener'), ubicEstado: ubic('ubicEstado'), ubicAhora: ubic('ubicAhora'), ajustes: function () { return N().abrirAjustes(); }, dictar: function () { return N().dictar(); }, avisoUbicacion: avisoUbicacion, google: google, driveToken: driveToken, driveOlvidar: driveOlvidar, borrarTracks: function () { return N().trackBorrar({}); }, seguir: seguir, leerYa: leer, atras: atras };
  document.addEventListener('DOMContentLoaded', function () {
    var s = document.createElement('style'); s.textContent = '#recau{display:none!important}'; document.head.appendChild(s);
  });
})();
