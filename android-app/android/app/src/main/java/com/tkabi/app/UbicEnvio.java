package com.tkabi.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Envía la ubicación de la persona al responsable del mapa, con las mismas reglas que ubic.js: se anota seguido, pero se
 * envía cada 2 minutos en movimiento y cada 5 si está quieta. No usa nada de Android, para poder probarlo aparte.
 * «config» lo escribe la app al empezar; «estado» lo escribe este proceso y la app solo lo lee.
 */
final class UbicEnvio {

    static final int NADA = 0, ENVIADO = 1, SIN_RED = 2, FIN = 3;
    static final long MINUTO = 60_000;
    private static final int TOPE = 200;
    private static final Pattern CAMPO = Pattern.compile("\"(id_token|refresh_token)\"\\s*:\\s*\"([^\"]+)\"");

    String firestore = "https://firestore.googleapis.com/v1/projects/tkabi-app/databases/(default)/documents";
    String sesion = "https://securetoken.googleapis.com/v1/token";
    long enMovimiento = 2 * MINUTO, quieta = 5 * MINUTO;

    private final File fConfig, fEstado, fRecorrido;
    final Properties c = new Properties();
    private final Properties e = new Properties();
    private final List<double[]> recorrido = new ArrayList<>();
    private double[] ultima; // lat, lng, milisegundos, precisión
    private double[] enviada;
    private String token;
    private long tokenHasta, espera;
    boolean ahora = false;

    static File config(File carpeta) {
        return new File(carpeta, "ubic.config");
    }

    static File estado(File carpeta) {
        return new File(carpeta, "ubic.estado");
    }

    private static File archivoRecorrido(File carpeta) {
        return new File(carpeta, "ubic.recorrido");
    }

    static void borrar(File carpeta) {
        config(carpeta).delete();
        archivoRecorrido(carpeta).delete();
    }

    UbicEnvio(File carpeta) throws IOException {
        fConfig = config(carpeta);
        fEstado = estado(carpeta);
        fRecorrido = archivoRecorrido(carpeta);
        c.putAll(leer(fConfig));
        // el estado y el recorrido de una vez anterior no sirven para esta
        Properties p = leer(fEstado);
        if (c.getProperty("id", "").equals(p.getProperty("id", ""))) {
            e.putAll(p);
            if (fRecorrido.exists()) {
                for (String l : Files.readAllLines(fRecorrido.toPath(), StandardCharsets.UTF_8)) {
                    String[] x = l.split(",");
                    if (x.length == 3) recorrido.add(new double[] { Double.parseDouble(x[0]), Double.parseDouble(x[1]), Double.parseDouble(x[2]) });
                }
            }
        } else {
            fRecorrido.delete();
            e.setProperty("id", c.getProperty("id", ""));
            guardarEstado();
        }
    }

    static Properties leer(File f) throws IOException {
        Properties p = new Properties();
        if (f.exists()) try (InputStream i = new FileInputStream(f)) {
            p.load(i);
        }
        return p;
    }

    static void escribir(File f, Properties p) throws IOException {
        File t = new File(f.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(t)) {
            p.store(o, null);
        }
        Files.move(t.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING);
    }

    private void guardarEstado() throws IOException {
        escribir(fEstado, e);
    }

    private long num(Properties p, String k) {
        try {
            return Long.parseLong(p.getProperty(k, "0"));
        } catch (NumberFormatException x) {
            return 0;
        }
    }

    static double metros(double aLat, double aLng, double bLat, double bLng) {
        double r = Math.PI / 180, x = (bLng - aLng) * r * Math.cos((aLat + bLat) / 2 * r), y = (bLat - aLat) * r;
        return Math.sqrt(x * x + y * y) * 6371008.8;
    }

    synchronized void punto(double lat, double lng, long t, double precision) {
        if (precision > 100) return;
        ultima = new double[] { lat, lng, t, precision };
        double s = Math.round(t / 1000.0);
        if (!recorrido.isEmpty()) {
            double[] u = recorrido.get(recorrido.size() - 1);
            if (s - u[2] < 30 || (metros(u[0], u[1], lat, lng) < 25 && s - u[2] < 600)) return;
        }
        recorrido.add(new double[] { lat, lng, s });
        if (recorrido.size() > TOPE) for (int i = TOPE / 2 - 1; i > 0; i -= 2) recorrido.remove(i);
        try {
            Files.write(fRecorrido.toPath(), cadena("\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException x) {
            // se conserva en memoria
        }
    }

    synchronized String cadena(String sep) {
        StringBuilder b = new StringBuilder();
        for (double[] q : recorrido) {
            if (b.length() > 0) b.append(sep);
            b.append(String.format(Locale.US, "%.5f,%.5f,%d", q[0], q[1], (long) q[2]));
        }
        return b.toString();
    }

    synchronized int puntos() {
        return recorrido.size();
    }

    boolean vencido(long n) {
        return n > num(c, "hasta");
    }

    synchronized boolean toca(long n) {
        if (ultima == null) return false;
        long ult = num(e, "ult"), d = n - ult;
        if (ahora && d >= MINUTO) return true;
        if (n < espera) return false;
        if (ult == 0) return true;
        boolean m = enviada == null || metros(enviada[0], enviada[1], ultima[0], ultima[1]) > 40;
        return (m && d >= enMovimiento) || d >= quieta;
    }

    /** Hace un envío. Se llama fuera del hilo principal. */
    int enviar() {
        double[] u;
        synchronized (this) {
            u = ultima;
        }
        if (u == null) return NADA;
        ahora = false;
        boolean creado = "1".equals(e.getProperty("creado"));
        try {
            int r = commit(cuerpo(u, creado));
            if (r == 401) {
                token = null;
                r = commit(cuerpo(u, creado));
            }
            if (r == 200) {
                e.setProperty("ult", String.valueOf(System.currentTimeMillis()));
                e.setProperty("creado", "1");
                e.setProperty("sin", "0");
                guardarEstado();
                enviada = u;
                espera = 0;
                return ENVIADO;
            }
            // 403: o lo retiraron (su documento ya no está), o fue un rechazo pasajero
            if (r == 403 && (!creado || pedir("GET", doc(), null, true) != 200)) return fin("retirado");
        } catch (SesionVencida x) {
            return fin("sesion");
        } catch (IOException x) {
            // sin señal: se intenta más tarde
        }
        espera = System.currentTimeMillis() + Math.min(MINUTO, enMovimiento);
        e.setProperty("sin", "1");
        try {
            guardarEstado();
        } catch (IOException x) {
            // solo afecta el texto que ve la persona
        }
        return SIN_RED;
    }

    private int fin(String por) {
        e.setProperty("err", por);
        try {
            guardarEstado();
        } catch (IOException x) {
            // la app lo notará porque el servicio ya no está activo
        }
        return FIN;
    }

    private String doc() {
        return firestore + "/proyectos/" + c.getProperty("pid") + "/ubic/" + c.getProperty("uid");
    }

    private String cuerpo(double[] u, boolean creado) {
        String campos = "\"nom\":" + txt(c.getProperty("nom", "")) + ",\"org\":" + txt(c.getProperty("org", "")) +
            ",\"lat\":" + dec(u[0], 7) + ",\"lng\":" + dec(u[1], 7) + ",\"ac\":" + dec(u[3], 0) + ",\"tg\":" + dec(u[2], 0) +
            ",\"pts\":" + txt(cadena(";")) + ",\"fin\":{\"booleanValue\":false}";
        return "{\"writes\":[{\"update\":{\"name\":" + js("projects/tkabi-app/databases/(default)/documents/proyectos/" + c.getProperty("pid") + "/ubic/" + c.getProperty("uid")) +
            ",\"fields\":{" + campos + "}},\"updateTransforms\":[{\"fieldPath\":\"t\",\"setToServerValue\":\"REQUEST_TIME\"}" +
            (creado ? "" : ",{\"fieldPath\":\"ini\",\"setToServerValue\":\"REQUEST_TIME\"}") + "]" +
            (creado ? ",\"updateMask\":{\"fieldPaths\":[\"nom\",\"org\",\"lat\",\"lng\",\"ac\",\"tg\",\"pts\",\"fin\"]}" : "") + "}]}";
    }

    private static String dec(double v, int d) {
        return "{\"doubleValue\":" + String.format(Locale.US, "%." + d + "f", v) + "}";
    }

    private static String txt(String s) {
        return "{\"stringValue\":" + js(s) + "}";
    }

    static String js(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char x : s.toCharArray()) {
            if (x == '"' || x == '\\') b.append('\\').append(x);
            else if (x < 32) b.append(String.format("\\u%04x", (int) x));
            else b.append(x);
        }
        return b.append('"').toString();
    }

    private static final class SesionVencida extends IOException {}

    private int commit(String cuerpo) throws IOException {
        return pedir("POST", firestore + ":commit", cuerpo, true);
    }

    private int pedir(String metodo, String url, String cuerpo, boolean firmado) throws IOException {
        if (firmado) renovar();
        HttpURLConnection h = abrir(metodo, url);
        try {
            if (firmado) h.setRequestProperty("Authorization", "Bearer " + token);
            if (cuerpo != null) mandar(h, "application/json; charset=utf-8", cuerpo);
            return h.getResponseCode();
        } finally {
            h.disconnect();
        }
    }

    private static HttpURLConnection abrir(String metodo, String url) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setRequestMethod(metodo);
        h.setConnectTimeout(20_000);
        h.setReadTimeout(20_000);
        return h;
    }

    private static void mandar(HttpURLConnection h, String tipo, String cuerpo) throws IOException {
        byte[] b = cuerpo.getBytes(StandardCharsets.UTF_8);
        h.setDoOutput(true);
        h.setRequestProperty("Content-Type", tipo);
        h.setFixedLengthStreamingMode(b.length);
        h.getOutputStream().write(b);
    }

    /** El permiso de la sesión dura una hora; se renueva como lo hace Firebase. */
    private void renovar() throws IOException {
        if (token != null && System.currentTimeMillis() < tokenHasta) return;
        HttpURLConnection h = abrir("POST", sesion + "?key=" + URLEncoder.encode(c.getProperty("llave", ""), "UTF-8"));
        try {
            mandar(h, "application/x-www-form-urlencoded", "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(c.getProperty("refresco", ""), "UTF-8"));
            int r = h.getResponseCode();
            if (r == 400 || r == 403) throw new SesionVencida();
            if (r != 200) throw new IOException("sesión " + r);
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            try (InputStream i = h.getInputStream()) {
                for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
            }
            Matcher m = CAMPO.matcher(new String(o.toByteArray(), StandardCharsets.UTF_8));
            String nuevo = null;
            while (m.find()) {
                if (m.group(1).equals("id_token")) token = m.group(2);
                else nuevo = m.group(2);
            }
            if (token == null) throw new IOException("sesión");
            tokenHasta = System.currentTimeMillis() + 50 * MINUTO;
            if (nuevo != null && !nuevo.equals(c.getProperty("refresco")) && fConfig.exists()) {
                c.setProperty("refresco", nuevo);
                escribir(fConfig, c);
            }
        } finally {
            h.disconnect();
        }
    }
}
