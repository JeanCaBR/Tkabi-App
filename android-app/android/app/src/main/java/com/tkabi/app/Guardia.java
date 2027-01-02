package com.tkabi.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;

/**
 * Lo que hace GuardiaService, sin nada de Android para poder probarlo en una computadora:
 * 1) Modo guardia: pregunta a la nube si hay emergencias en los mapas del dueño.
 * 2) Envío pendiente: insiste con la emergencia de quien pide ayuda y avisa cuando el responsable la vio.
 */
final class Guardia {

    static final long MINUTO = 60_000;
    static final class SesionVencida extends IOException {}

    /* ---------- archivos ---------- */
    static File config(File d) { return new File(d, "guardia.cfg"); }
    static File estado(File d) { return new File(d, "guardia.est"); }
    static File cola(File d) { return new File(d, "emergencia.cola"); }

    static List<String> pids(Properties p) {
        List<String> l = new ArrayList<>();
        for (String s : p.getProperty("pids", "").split(",")) if (!s.isEmpty()) l.add(s);
        return l;
    }

    static long num(Properties p, String k) {
        try {
            return Long.parseLong(p.getProperty(k, "0"));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /* ---------- nube ---------- */
    static final class Resp {
        final int codigo;
        final String texto;
        Resp(int c, String t) { codigo = c; texto = t; }
    }

    static String firestore = "https://firestore.googleapis.com/v1/projects/tkabi-app/databases/(default)/documents";
    static String sesion = "https://securetoken.googleapis.com/v1/token";
    private static final String NOMBRE = "projects/tkabi-app/databases/(default)/documents/";

    /** Una sesión de Firebase: el permiso dura una hora y se renueva solo. */
    static final class Nube {
        final String llave;
        String refresco;
        private String token;
        private long vence;

        Nube(String llave, String refresco) {
            this.llave = llave;
            this.refresco = refresco;
        }

        Resp pedir(String metodo, String url, String cuerpo) throws IOException {
            Resp r = una(metodo, url, cuerpo);
            if (r.codigo != 401) return r;
            token = null;
            return una(metodo, url, cuerpo);
        }

        private Resp una(String metodo, String url, String cuerpo) throws IOException {
            if (token == null || System.currentTimeMillis() > vence) {
                Resp s = http("POST", sesion + "?key=" + URLEncoder.encode(llave, "UTF-8"), "application/x-www-form-urlencoded",
                    "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refresco, "UTF-8"), null);
                if (s.codigo == 400 || s.codigo == 403) throw new SesionVencida();
                if (s.codigo != 200) throw new IOException("sesión " + s.codigo);
                Object o = Json.leer(s.texto);
                token = Json.texto(o, "id_token");
                if (token == null) throw new IOException("sesión");
                String n = Json.texto(o, "refresh_token");
                if (n != null) refresco = n;
                vence = System.currentTimeMillis() + 50 * MINUTO;
            }
            return http(metodo, url, "application/json; charset=utf-8", cuerpo, token);
        }

        private static Resp http(String metodo, String url, String tipo, String cuerpo, String token) throws IOException {
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            try {
                h.setRequestMethod(metodo);
                h.setConnectTimeout(20_000);
                h.setReadTimeout(20_000);
                if (token != null) h.setRequestProperty("Authorization", "Bearer " + token);
                if (cuerpo != null) {
                    byte[] b = cuerpo.getBytes(StandardCharsets.UTF_8);
                    h.setDoOutput(true);
                    h.setRequestProperty("Content-Type", tipo);
                    h.setFixedLengthStreamingMode(b.length);
                    h.getOutputStream().write(b);
                }
                int c = h.getResponseCode();
                InputStream i = c < 400 ? h.getInputStream() : h.getErrorStream();
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                if (i != null) try (InputStream x = i) {
                    byte[] b = new byte[8192];
                    for (int n; (n = x.read(b)) > 0; ) if (o.size() < 2_000_000) o.write(b, 0, n);
                }
                return new Resp(c, new String(o.toByteArray(), StandardCharsets.UTF_8));
            } finally {
                h.disconnect();
            }
        }
    }

    /* ---------- modo guardia ---------- */
    static final class Emergencia {
        String pid, id, tipo, nom, txt, rec, tel, est;
        int cant;
        boolean cancelada;

        /** Almuerzo, agua, radio…: llega como aviso normal; la alarma se guarda para cuando hay alguien en peligro. */
        boolean apoyo() { return "apoyo".equals(tipo); }

        boolean pide911() { return !apoyo() && rec.startsWith("Llamar al 9-1-1"); }

        String titulo() {
            if (apoyo()) return rec.isEmpty() ? "Piden apoyo" : "Piden apoyo: " + rec;
            return "Emergencia: " + nombreTipo(tipo).toLowerCase(java.util.Locale.ROOT) + (pide911() ? ". PIDE LLAMAR AL 9-1-1" : "");
        }

        String detalle() {
            StringBuilder b = new StringBuilder(nom);
            b.append(". Personas: ").append(cant == 0 ? "no se sabe" : cant >= 4 ? "4 o más" : String.valueOf(cant)).append('.');
            if (!txt.isEmpty()) b.append(' ').append(txt).append('.');
            if (!rec.isEmpty() && !apoyo()) b.append(" Necesitan: ").append(rec).append('.');
            if (!tel.isEmpty()) b.append(" Tel. ").append(tel);
            return b.toString();
        }
    }

    static String nombreTipo(String t) {
        String[][] l = { { "cortadura", "Cortadura" }, { "picadura", "Picadura" }, { "serpiente", "Mordedura de serpiente" }, { "calor", "Golpe de calor" },
            { "desmayo", "Desmayo" }, { "quemadura", "Quemadura" }, { "golpe", "Golpe o caída" }, { "humo", "Le cuesta respirar" },
            { "atrapados", "Atrapados" }, { "perdidos", "Perdidos" } };
        for (String[] x : l) if (x[0].equals(t)) return x[1];
        return "Piden ayuda";
    }

    /** ¿Lo que está en cola es una solicitud de apoyo? (las comillas de lo que escribe la persona van escapadas en el cuerpo) */
    static boolean colaApoyo(Properties c) { return c.getProperty("cuerpo", "").contains("\"tipo\":{\"stringValue\":\"apoyo\"}"); }

    /** Emergencias sin ver de un mapa. Devuelve null si la nube no lo permite (el proyecto ya no existe o no es suyo). */
    static List<Emergencia> pendientes(Nube n, String pid) throws IOException {
        Resp r = n.pedir("POST", firestore + "/proyectos/" + pid + ":runQuery", "{\"structuredQuery\":{\"from\":[{\"collectionId\":\"emerg\"}],\"limit\":60}}");
        if (r.codigo == 403 || r.codigo == 404) return null;
        if (r.codigo != 200) throw new IOException("nube " + r.codigo);
        List<Emergencia> l = new ArrayList<>();
        Object a = Json.leer(r.texto);
        if (!(a instanceof List)) throw new IOException("respuesta");
        for (Object x : (List<?>) a) {
            Object d = Json.en(x, "document");
            if (d == null) continue;
            Object f = Json.en(d, "fields");
            String nombre = String.valueOf(Json.texto(d, "name"));
            Emergencia e = new Emergencia();
            e.pid = pid;
            e.id = nombre.substring(nombre.lastIndexOf('/') + 1);
            e.tipo = campo(f, "tipo", 30);
            e.nom = campo(f, "nom", 100);
            e.txt = campo(f, "txt", 500);
            e.rec = campo(f, "rec", 200);
            e.tel = campo(f, "tel", 20);
            e.est = campo(f, "est", 20);
            Object c = Json.en(Json.en(f, "cant"), "doubleValue");
            if (c == null) c = Json.en(Json.en(f, "cant"), "integerValue");
            try {
                e.cant = c == null ? 0 : (int) Double.parseDouble(String.valueOf(c));
            } catch (NumberFormatException z) {
                e.cant = 0;
            }
            e.cancelada = Boolean.TRUE.equals(Json.en(Json.en(f, "can"), "booleanValue"));
            if ("nueva".equals(e.est) && !e.cancelada) l.add(e);
        }
        return l;
    }

    private static String campo(Object f, String k, int max) {
        String s = Json.texto(Json.en(f, k), "stringValue");
        if (s == null) return "";
        s = s.replaceAll("\\s+", " ").trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    static boolean recibir(Nube n, String pid, String id) throws IOException {
        if (!pid.matches("[A-Za-z0-9_-]{3,120}") || !id.matches("[A-Za-z0-9_-]{3,140}")) return false;
        return n.pedir("POST", firestore + ":commit", "{\"writes\":[{\"update\":{\"name\":\"" + NOMBRE + "proyectos/" + pid + "/emerg/" + id +
            "\",\"fields\":{\"est\":{\"stringValue\":\"vista\"}}},\"updateMask\":{\"fieldPaths\":[\"est\"]},\"updateTransforms\":[{\"fieldPath\":\"tv\",\"setToServerValue\":\"REQUEST_TIME\"}]}]}").codigo == 200;
    }

    /* ---------- envío pendiente de quien pide ayuda ---------- */
    static final int SIN_RED = 0, ENVIADA = 1, VISTA = 2, CERRADA = 3, RECHAZADA = 4;

    /** Un intento: la envía si falta; si ya se envió, revisa si el responsable la vio. «c» guarda pid, eid, tl y cuerpo. */
    static int intentar(Nube n, Properties c) throws IOException {
        String doc = firestore + "/proyectos/" + c.getProperty("pid") + "/emerg/" + c.getProperty("eid");
        for (int k = 0; k < 20 && !"1".equals(c.getProperty("enviada")); k++) {
            doc = firestore + "/proyectos/" + c.getProperty("pid") + "/emerg/" + c.getProperty("eid");
            Resp r = n.pedir("POST", firestore + ":commit", c.getProperty("cuerpo").replace("@EID@", c.getProperty("eid")));
            if (r.codigo != 200 && r.codigo != 403) throw new IOException("nube " + r.codigo);
            if (r.codigo == 403) {
                // pudo haber llegado antes (desde la pantalla o en un intento cuya respuesta se perdió)
                Resp g = n.pedir("GET", doc, null);
                if (g.codigo != 200 && g.codigo != 403 && g.codigo != 404) throw new IOException("nube " + g.codigo);
                if (g.codigo != 200) return RECHAZADA;
                Object t = Json.en(Json.en(Json.en(Json.leer(g.texto), "fields"), "tl"), "doubleValue");
                if (t == null) t = Json.en(Json.en(Json.en(Json.leer(g.texto), "fields"), "tl"), "integerValue");
                if (t == null || Math.abs(Double.parseDouble(String.valueOf(t)) - Double.parseDouble(c.getProperty("tl", "0"))) > 1) {
                    // ese número lo ocupa otra emergencia suya: se usa el siguiente, igual que en la pantalla
                    String e = c.getProperty("eid");
                    int g0 = e.lastIndexOf('_');
                    c.setProperty("eid", e.substring(0, g0 + 1) + (Integer.parseInt(e.substring(g0 + 1)) % 20 + 1));
                    continue;
                }
            }
            c.setProperty("enviada", "1");
            return ENVIADA;
        }
        if (!"1".equals(c.getProperty("enviada"))) return RECHAZADA;
        Resp g = n.pedir("GET", doc, null);
        if (g.codigo == 404) return CERRADA;
        if (g.codigo != 200) throw new IOException("nube " + g.codigo);
        Object f = Json.en(Json.leer(g.texto), "fields");
        String e = campo(f, "est", 20);
        c.setProperty("resp", campo(f, "resp", 200));
        return e.equals("vista") ? VISTA : e.equals("cerrada") ? CERRADA : ENVIADA;
    }

    /* ---------- lector de JSON (objetos → Map, listas → List) ---------- */
    static final class Json {
        private final String s;
        private int i = 0;

        private Json(String s) { this.s = s; }

        static Object leer(String s) throws IOException {
            try {
                return new Json(s).valor(0);
            } catch (RuntimeException e) {
                throw new IOException("respuesta ilegible");
            }
        }

        static Object en(Object o, String k) { return o instanceof Map ? ((Map<?, ?>) o).get(k) : null; }

        static String texto(Object o, String k) {
            Object v = en(o, k);
            return v instanceof String ? (String) v : null;
        }

        private void esp() { while (i < s.length() && s.charAt(i) <= ' ') i++; }

        private Object valor(int n) {
            if (n > 40) throw new IllegalStateException();
            esp();
            char c = s.charAt(i);
            if (c == '{') {
                Map<String, Object> m = new HashMap<>();
                i++;
                for (esp(); s.charAt(i) != '}'; esp()) {
                    if (s.charAt(i) == ',') { i++; esp(); }
                    String k = cadena();
                    esp();
                    if (s.charAt(i++) != ':') throw new IllegalStateException();
                    m.put(k, valor(n + 1));
                }
                i++;
                return m;
            }
            if (c == '[') {
                List<Object> l = new ArrayList<>();
                i++;
                for (esp(); s.charAt(i) != ']'; esp()) {
                    if (s.charAt(i) == ',') i++;
                    l.add(valor(n + 1));
                }
                i++;
                return l;
            }
            if (c == '"') return cadena();
            int a = i;
            while (i < s.length() && "+-.eE".indexOf(s.charAt(i)) >= 0 || i < s.length() && Character.isLetterOrDigit(s.charAt(i))) i++;
            String t = s.substring(a, i);
            if (t.equals("true")) return Boolean.TRUE;
            if (t.equals("false")) return Boolean.FALSE;
            if (t.equals("null")) return null;
            return Double.valueOf(t);
        }

        private String cadena() {
            if (s.charAt(i++) != '"') throw new IllegalStateException();
            StringBuilder b = new StringBuilder();
            for (char c; (c = s.charAt(i++)) != '"'; ) {
                if (c != '\\') { b.append(c); continue; }
                c = s.charAt(i++);
                switch (c) {
                    case 'n': b.append('\n'); break;
                    case 't': b.append('\t'); break;
                    case 'r': b.append('\r'); break;
                    case 'b': b.append('\b'); break;
                    case 'f': b.append('\f'); break;
                    case 'u': b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                    default: b.append(c);
                }
            }
            return b.toString();
        }
    }
}
