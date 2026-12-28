/* Comprueba las reglas de Firestore en el emulador de Google (se ejecuta en GitHub Actions). */
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as si, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, deleteDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
let E;
const P = 'jefe_1';
before(async () => { E = await initializeTestEnvironment({ projectId: 'demo-tkabi', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } }); });
after(() => E.cleanup());
const cta = (u, ok = true) => E.authenticatedContext(u, { email: u + '@x.co', email_verified: ok }).firestore();
const base = o => ({ nom: 'Ana Mora', org: 'SINAC', lat: 10, lng: -84, ac: 5, tg: 1, pts: '10.0,-84.0,1', fin: false, ini: serverTimestamp(), t: serverTimestamp(), ...o });
const U = (db, u = 'ana') => doc(db, `proyectos/${P}/ubic/${u}`);
const siembra = f => E.withSecurityRulesDisabled(c => f(c.firestore()));
beforeEach(async () => {
  await E.clearFirestore();
  await siembra(async d => {
    await setDoc(doc(d, 'usuarios/jefe'), { rol: 'editor', max: 3, nom: 'Jefe Uno' });
    for (const u of ['ana', 'luis', 'otro']) await setDoc(doc(d, 'usuarios/' + u), { rol: 'consulta', max: 3, nom: u === 'ana' ? 'Ana Mora' : 'Luis Vega', org: 'SINAC' });
    await setDoc(doc(d, 'usuarios/sin'), { rol: 'consulta', max: 3, nom: '' });
    await setDoc(doc(d, 'proyectos/' + P), { nom: 'X', owner: 'jefe', uids: ['jefe'], miembros: { jefe: 'owner' }, rev: 1, ubi: true });
    await setDoc(doc(d, `proyectos/${P}/datos/sci207`), { k: 'sci207', n: 0, c: 1, v: '{}' });
    await setDoc(doc(d, `proyectos/${P}/datos/mapa-incendio`), { k: 'mapa-incendio', n: 0, c: 1, v: '{}' });
    for (const u of ['ana', 'luis', 'sin']) await setDoc(doc(d, `proyectos/${P}/union/${u}`), { token: 't', rol: 'visor', t: 1 });
  });
});
const vieja = (seg, o) => siembra(d => setDoc(U(d), base({ ini: Timestamp.fromMillis(Date.now() - 3600e3), t: Timestamp.fromMillis(Date.now() - seg * 1000), ...o })));

test('quien entró con el QR y tiene perfil envía su ubicación', () => si(setDoc(U(cta('ana')), base())));
test('sin correo confirmado no', () => no(setDoc(U(cta('ana', false)), base())));
test('sin cuenta (anónimo) no', () => no(setDoc(U(E.authenticatedContext('ana').firestore()), base())));
test('sin sesión no', () => no(setDoc(U(E.unauthenticatedContext().firestore()), base())));
test('sin haber abierto el QR no', () => no(setDoc(U(cta('otro'), 'otro'), base({ nom: 'Luis Vega' }))));
test('sin nombre en el perfil no', () => no(setDoc(U(cta('sin'), 'sin'), base({ nom: '', org: '' }))));
test('a nombre de otra persona no', () => no(setDoc(U(cta('luis')), base())));
test('con un nombre falso no', () => no(setDoc(U(cta('ana')), base({ nom: 'Comandante' }))));
test('si el dueño no lo activó no', async () => { await siembra(d => updateDoc(doc(d, 'proyectos/' + P), { ubi: false })); await no(setDoc(U(cta('ana')), base())); });
test('demasiado grande, con campos extra o fuera del mundo no', async () => {
  await no(setDoc(U(cta('ana')), base({ pts: 'x'.repeat(8001) })));
  await no(setDoc(U(cta('ana')), base({ extra: 1 })));
  await no(setDoc(U(cta('ana')), base({ lat: 91 })));
  await no(setDoc(U(cta('ana')), base({ t: Timestamp.fromMillis(1) })));
});
const camb = o => ({ lat: 10.1, t: serverTimestamp(), ...o });
test('dos envíos seguidos no; pasado un minuto sí', async () => { await vieja(10); await no(updateDoc(U(cta('ana')), camb())); await vieja(61); await si(updateDoc(U(cta('ana')), camb())); });
test('terminar se permite enseguida, pero una sola vez', async () => { await vieja(5); await si(updateDoc(U(cta('ana')), { fin: true, t: serverTimestamp() })); await no(updateDoc(U(cta('ana')), { fin: true, t: serverTimestamp() })); });
test('borrar y crear de nuevo no sirve para saltarse el límite', async () => { await vieja(5); await no(deleteDoc(U(cta('ana')))); await vieja(61); await si(deleteDoc(U(cta('ana')))); });
test('solo el dueño lee las ubicaciones; cada quien, la suya', async () => {
  await vieja(61);
  await si(getDocs(collection(cta('jefe'), `proyectos/${P}/ubic`))); await si(getDoc(U(cta('ana'))));
  await no(getDoc(U(cta('luis')))); await no(getDocs(collection(cta('luis'), `proyectos/${P}/ubic`))); await no(getDocs(collection(cta('ana'), `proyectos/${P}/ubic`)));
});
test('el dueño activa, retira y borra; los demás no', async () => {
  await vieja(5);
  await si(updateDoc(doc(cta('jefe'), 'proyectos/' + P), { ubi: true })); await no(updateDoc(doc(cta('ana'), 'proyectos/' + P), { ubi: false }));
  await no(deleteDoc(U(cta('luis')))); await si(deleteDoc(doc(cta('jefe'), `proyectos/${P}/union/ana`))); await si(deleteDoc(U(cta('jefe'))));
  await no(setDoc(U(cta('ana')), base()));
});
test('lo de siempre: con el QR se ve el mapa, no el registro de víctimas', async () => {
  await si(getDoc(doc(cta('ana'), `proyectos/${P}/datos/mapa-incendio`))); await no(getDoc(doc(cta('ana'), `proyectos/${P}/datos/sci207`))); await no(getDoc(doc(cta('otro'), `proyectos/${P}/datos/mapa-incendio`)));
});
/* editores: rol y correo confirmado */
const nuevo = { nom: 'Y', owner: 'jefe', uids: ['jefe'], miembros: { jefe: 'owner' }, rev: 0, claves: {} };
const trozo = v => ({ k: 'mapa-incendio', n: 0, c: 1, v });
const mapa = db => doc(db, `proyectos/${P}/datos/mapa-incendio`);
test('editor con correo confirmado: crea, guarda (también comprimido) e invita', async () => {
  const d = cta('jefe');
  await si(setDoc(doc(d, 'proyectos/jefe_2'), nuevo)); await si(setDoc(mapa(d), trozo('z1:eJyrVkrLz1eyUlAqSyxSqgUAJ/0E1Q=='))); await si(updateDoc(doc(d, 'proyectos/' + P), { rev: 2 }));
  await si(setDoc(doc(d, `proyectos/${P}/invitaciones/abc`), { rol: 'visor', exp: Date.now() + 1e6 }));
});
test('editor sin correo confirmado: no crea, ni guarda, ni invita, ni activa ubicaciones', async () => {
  const d = cta('jefe', false);
  await no(setDoc(doc(d, 'proyectos/jefe_2'), nuevo)); await no(setDoc(mapa(d), trozo('{}'))); await no(updateDoc(doc(d, 'proyectos/' + P), { rev: 2 }));
  await no(updateDoc(doc(d, 'proyectos/' + P), { ubi: true })); await no(setDoc(doc(d, `proyectos/${P}/invitaciones/abc`), { rol: 'visor', exp: Date.now() + 1e6 }));
});
test('editor sin correo confirmado: sí lee y borra lo suyo', async () => {
  const d = cta('jefe', false);
  await si(getDoc(mapa(d))); await si(deleteDoc(mapa(d))); await si(deleteDoc(doc(d, `proyectos/${P}/union/ana`))); await si(deleteDoc(doc(d, 'proyectos/' + P)));
});
test('cuenta de consulta, aun con correo confirmado: no crea proyectos', () => no(setDoc(doc(cta('luis'), 'proyectos/luis_1'), { ...nuevo, owner: 'luis', uids: ['luis'], miembros: { luis: 'owner' } })));
test('quien entró con el QR ve el mapa aunque no tenga correo confirmado', () => si(getDoc(mapa(cta('ana', false)))));
