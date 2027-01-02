package com.tkabi.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;

/**
 * Seguridad en campo con el teléfono bloqueado. Para el dueño del mapa: el «modo guardia», que revisa cada minuto si alguien
 * pidió ayuda y suena como alarma. Para quien pide ayuda: insiste con el envío aunque cierre el mapa.
 * Termina cuando no queda ninguna de las dos cosas. Todo ocurre en el hilo «guardia».
 */
public class GuardiaService extends Service {

    static final String SILENCIO = "silencio", RECIBIDO = "recibido", PRUEBA = "prueba";
    private static final int AVISO = 42, SIN_SENAL = 43, ENVIO = 44, FIN = 45, PROBAR = 46;
    static final String CANAL = "guardia", CANAL_ALARMA = "emergencia2", CANAL_AVISO = "guardia-avisos";

    private HandlerThread hilo;
    private Handler h;
    private PowerManager.WakeLock despierto;
    private MediaPlayer sonido;
    private int volumenAntes = -1;
    private final Map<String, Long> silenciadas = new HashMap<>();
    private final Map<String, Guardia.Emergencia> activas = new HashMap<>();
    private final Map<String, Integer> negados = new HashMap<>();
    private Guardia.Nube nubeG, nubeE;
    private String idG = "", idE = "";
    private long bien = 0;
    private long pruebaHasta = 0;
    private boolean avisoSinSenal = false;

    @SuppressLint("WakelockTimeout")
    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = nm();
        NotificationChannel a = new NotificationChannel(CANAL, "Modo guardia", NotificationManager.IMPORTANCE_LOW);
        a.setDescription("Se muestra mientras Tkabi App espera avisos de «Pedir ayuda» o envía el suyo");
        nm.createNotificationChannel(a);
        // la alarma continua la pone el servicio. El canal también lleva sonido y vibración propios: algunos teléfonos
        // tratan como «silencioso» el que no los tiene y no lo muestran en la pantalla
        nm.deleteNotificationChannel("emergencia");
        NotificationChannel b = new NotificationChannel(CANAL_ALARMA, "Emergencias", NotificationManager.IMPORTANCE_HIGH);
        b.setDescription("Alguien está en peligro en un mapa suyo");
        b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        b.enableVibration(true);
        b.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(b);
        NotificationChannel c = new NotificationChannel(CANAL_AVISO, "Avisos de guardia", NotificationManager.IMPORTANCE_HIGH);
        c.setDescription("Solicitudes de apoyo, pérdida de señal, fin de la guardia y respuesta a lo que usted pidió");
        nm.createNotificationChannel(c);
        hilo = new HandlerThread("guardia");
        hilo.start();
        h = new Handler(hilo.getLooper());
        despierto = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tkabi:guardia");
        despierto.acquire();
        bien = System.currentTimeMillis();
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(AVISO, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(AVISO, aviso());
        } catch (RuntimeException e) {
            Log.e("Tkabi", "Android no permitió la guardia", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        String a = i == null || i.getAction() == null ? "" : i.getAction();
        String pid = i == null ? null : i.getStringExtra("pid"), id = i == null ? null : i.getStringExtra("id");
        h.removeCallbacks(vuelta);
        h.post(() -> {
            if (a.equals(PRUEBA)) {
                pruebaHasta = System.currentTimeMillis() + 5000;
                nm().notify(PROBAR, base(CANAL_ALARMA, "Prueba de emergencia", "Así le avisará Tkabi App. Si ve este aviso y lo escucha, todo está bien.", null)
                    .setPriority(NotificationCompat.PRIORITY_MAX).setCategory(NotificationCompat.CATEGORY_ALARM).setColor(0xFFC21F1F)
                    .setAutoCancel(true).setTimeoutAfter(5 * Guardia.MINUTO).build());
                sonar();
                h.postDelayed(() -> {
                    pruebaHasta = 0;
                    h.removeCallbacks(vuelta);
                    h.post(vuelta);
                }, 5000);
            } else if (a.equals(SILENCIO)) {
                for (String k : activas.keySet()) silenciadas.put(k, System.currentTimeMillis());
                callar();
            } else if (a.equals(RECIBIDO) && pid != null && id != null) recibir(pid, id);
        });
        h.post(vuelta);
        return START_STICKY;
    }

    private final Runnable vuelta = new Runnable() {
        @Override
        public void run() {
            File d = TrackArchivo.carpeta(GuardiaService.this);
            boolean g = Guardia.config(d).exists(), e = Guardia.cola(d).exists();
            long espera = Guardia.MINUTO;
            try {
                if (g) g = guardia(d);
                if (!g) {
                    for (String k : activas.keySet()) nm().cancel(k, 1);
                    nm().cancel(SIN_SENAL);
                    activas.clear();
                    callar();
                }
                if (e) e = envio(d);
            } catch (RuntimeException x) {
                Log.e("Tkabi", "Falla en la guardia", x);
            }
            boolean urge = false;
            for (Guardia.Emergencia x : activas.values()) if (!x.apoyo()) urge = true;
            if (urge || Guardia.cola(d).exists()) espera = 20_000;
            if (!Guardia.config(d).exists() && !Guardia.cola(d).exists() && pruebaHasta == 0) {
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return;
            }
            nm().notify(AVISO, aviso());
            h.removeCallbacks(this);
            h.postDelayed(this, espera);
        }
    };

    /* ---------- dueño del mapa ---------- */
    private boolean guardia(File d) {
        long n = System.currentTimeMillis();
        Properties c;
        try {
            c = UbicEnvio.leer(Guardia.config(d));
        } catch (IOException x) {
            return true;
        }
        if (c.isEmpty()) return false;
        if (n > Guardia.num(c, "hasta")) return terminar(d, "Pasaron 24 horas. Si sigue a cargo, actívelo de nuevo desde el mapa.");
        String id = c.getProperty("id", "");
        if (!id.equals(idG)) {
            idG = id;
            nubeG = new Guardia.Nube(c.getProperty("llave", ""), c.getProperty("refresco", ""));
            negados.clear();
            bien = n;
        }
        Map<String, Guardia.Emergencia> hay = new HashMap<>();
        List<String> quedan = new ArrayList<>(Guardia.pids(c));
        try {
            for (String pid : Guardia.pids(c)) {
                List<Guardia.Emergencia> l = Guardia.pendientes(nubeG, pid);
                if (l == null) {
                    int v = negados.merge(pid, 1, Integer::sum);
                    if (v >= 3) quedan.remove(pid);
                    continue;
                }
                negados.remove(pid);
                for (Guardia.Emergencia e : l) hay.put(pid + "/" + e.id, e);
            }
        } catch (Guardia.SesionVencida x) {
            return terminar(d, "Su sesión se cerró. Entre de nuevo en Tkabi App y actívelo otra vez.");
        } catch (IOException x) {
            sinSenal(n);
            repetir(n);
            return true;
        }
        if (!Guardia.config(d).exists()) return false;
        bien = n;
        if (avisoSinSenal) {
            avisoSinSenal = false;
            nm().cancel(SIN_SENAL);
        }
        guardarEstado(d);
        if (quedan.size() < Guardia.pids(c).size()) {
            if (quedan.isEmpty()) return terminar(d, "El mapa ya no está en la nube o esta cuenta no es la dueña.");
            c.setProperty("pids", String.join(",", quedan));
            try {
                // la persona pudo apagarla mientras tanto
                if (!Guardia.config(d).exists()) return false;
                UbicEnvio.escribir(Guardia.config(d), c);
            } catch (IOException x) {
                // se intenta en la próxima vuelta
            }
        }
        for (String k : new ArrayList<>(activas.keySet())) if (!hay.containsKey(k)) {
            nm().cancel(k, 1);
            activas.remove(k);
            silenciadas.remove(k);
        }
        for (Map.Entry<String, Guardia.Emergencia> e : hay.entrySet()) if (!activas.containsKey(e.getKey())) {
            activas.put(e.getKey(), e.getValue());
            nm().notify(e.getKey(), 1, avisoEmergencia(e.getValue(), c.getProperty("tit." + e.getValue().pid, "")));
        }
        repetir(n);
        return true;
    }

    /** Suena mientras haya alguna sin ver. Al silenciarla vuelve a sonar a los 5 minutos si nadie la ha recibido. */
    private void repetir(long n) {
        boolean toca = false;
        for (String k : activas.keySet()) {
            if (activas.get(k).apoyo()) continue;
            Long s = silenciadas.get(k);
            if (s == null || n - s > 5 * Guardia.MINUTO) {
                silenciadas.remove(k);
                toca = true;
            }
        }
        if (toca) sonar();
        else callar();
    }

    private void sinSenal(long n) {
        if (n - bien < 5 * Guardia.MINUTO || avisoSinSenal) return;
        avisoSinSenal = true;
        nm().notify(SIN_SENAL, base(CANAL_AVISO, "Guardia sin conexión", "Desde hace 5 minutos no se están recibiendo los avisos de «Pedir ayuda». Busque señal o manténgase en la radio.", null).setAutoCancel(true).build());
    }

    private boolean terminar(File d, String por) {
        Guardia.config(d).delete();
        nm().cancel(SIN_SENAL);
        nm().notify(FIN, base(CANAL_AVISO, "El modo guardia terminó", por, null).setAutoCancel(true).build());
        for (String k : activas.keySet()) nm().cancel(k, 1);
        return false;
    }

    private void recibir(String pid, String id) {
        String k = pid + "/" + id;
        boolean apoyo = activas.containsKey(k) && activas.get(k).apoyo();
        silenciadas.put(k, System.currentTimeMillis());
        callar();
        try {
            if (nubeG != null && Guardia.recibir(nubeG, pid, id)) {
                activas.remove(k);
                nm().cancel(k, 1);
                nm().notify(FIN, base(CANAL_AVISO, apoyo ? "Solicitud recibida" : "Emergencia recibida", "La persona ya ve que usted la recibió. Abra el mapa para atenderla.", pid).setAutoCancel(true).build());
                return;
            }
        } catch (IOException x) {
            // se avisa abajo
        }
        nm().notify(FIN, base(CANAL_AVISO, "No se pudo confirmar", "No hay señal: la persona todavía no sabe que usted la vio. Abra el mapa e intente de nuevo.", pid).setAutoCancel(true).build());
    }

    private void guardarEstado(File d) {
        Properties p = new Properties();
        p.setProperty("ult", String.valueOf(bien));
        try {
            UbicEnvio.escribir(Guardia.estado(d), p);
        } catch (IOException e) {
            // solo afecta la hora que ve la persona
        }
    }

    /* ---------- quien pide ayuda ---------- */
    private boolean envio(File d) {
        long n = System.currentTimeMillis();
        Properties c;
        try {
            c = UbicEnvio.leer(Guardia.cola(d));
        } catch (IOException x) {
            return true;
        }
        if (n > Guardia.num(c, "hasta")) {
            Guardia.cola(d).delete();
            return false;
        }
        if (!c.getProperty("id", "").equals(idE)) {
            idE = c.getProperty("id", "");
            nubeE = new Guardia.Nube(c.getProperty("llave", ""), c.getProperty("refresco", ""));
        }
        boolean antes = "1".equals(c.getProperty("enviada")), apoyo = Guardia.colaApoyo(c);
        int r;
        try {
            r = Guardia.intentar(nubeE, c);
        } catch (Guardia.SesionVencida x) {
            r = Guardia.RECHAZADA;
        } catch (IOException x) {
            r = Guardia.SIN_RED;
        }
        // mientras se intentaba, la persona pudo cancelarla o enviar otra
        try {
            if (!Guardia.cola(d).exists() || !UbicEnvio.leer(Guardia.cola(d)).getProperty("id", "").equals(idE)) return Guardia.cola(d).exists();
            if (r == Guardia.SIN_RED) return true;
            if (r == Guardia.ENVIADA) {
                if (!antes) {
                    c.setProperty("hasta", String.valueOf(n + 120 * Guardia.MINUTO));
                    UbicEnvio.escribir(Guardia.cola(d), c);
                    avisar(apoyo ? "Solicitud de apoyo enviada" : "Emergencia enviada", "El responsable todavía no la ha visto." + (apoyo ? "" : " Si es grave, llame al 9-1-1."));
                }
                return true;
            }
        } catch (IOException x) {
            return true;
        }
        Guardia.cola(d).delete();
        if (r == Guardia.VISTA) avisar(apoyo ? "El responsable vio su solicitud" : "El responsable vio su emergencia", c.getProperty("resp", "").isEmpty() ? "Siga atento a la radio y al teléfono." : "Mensaje: " + c.getProperty("resp"));
        else if (r == Guardia.RECHAZADA) avisar(apoyo ? "Solicitud SIN ENVIAR" : "Emergencia SIN ENVIAR", "La nube no la aceptó. Use la radio o el SMS" + (apoyo ? "." : ", o llame al 9-1-1."));
        return false;
    }

    private void avisar(String t, String x) {
        nm().notify(ENVIO, base(CANAL_AVISO, t, x, null).setAutoCancel(true).build());
    }

    /* ---------- sonido y avisos ---------- */
    private void sonar() {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null && sonido == null) {
            AudioAttributes a = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
            v.vibrate(VibrationEffect.createWaveform(new long[] { 0, 700, 400, 700, 1200 }, 0), a);
        }
        if (sonido != null) return;
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        try {
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM), v0 = am.getStreamVolume(AudioManager.STREAM_ALARM), min = (int) Math.ceil(max * .8);
            if (v0 < min) {
                am.setStreamVolume(AudioManager.STREAM_ALARM, min, 0);
                volumenAntes = v0;
            }
        } catch (SecurityException e) {
            // «No molestar» estricto: se usa el volumen que haya
        }
        Uri u = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM);
        for (Uri x : new Uri[] { u, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE) }) {
            if (x == null) continue;
            MediaPlayer m = new MediaPlayer();
            try {
                m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                m.setDataSource(this, x);
                m.setLooping(true);
                m.prepare();
                m.start();
                sonido = m;
                return;
            } catch (IOException | RuntimeException e) {
                m.release();
            }
        }
        // sin tono de alarma en el teléfono: queda la vibración
        sonido = new MediaPlayer();
    }

    private void callar() {
        if (sonido == null || pruebaHasta > System.currentTimeMillis()) return;
        try {
            sonido.stop();
        } catch (IllegalStateException e) {
            // no estaba sonando
        }
        sonido.release();
        sonido = null;
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null) v.cancel();
        if (volumenAntes >= 0) {
            try {
                ((AudioManager) getSystemService(Context.AUDIO_SERVICE)).setStreamVolume(AudioManager.STREAM_ALARM, volumenAntes, 0);
            } catch (SecurityException e) {
                // se queda como está
            }
            volumenAntes = -1;
        }
    }

    private NotificationManager nm() {
        return (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private NotificationCompat.Builder base(String canal, String titulo, String texto, String pid) {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        if (pid != null) i.setAction(Intent.ACTION_VIEW).setData(Uri.parse("https://tkabi-app.com/?guardia=" + Uri.encode(pid)));
        PendingIntent pi = PendingIntent.getActivity(this, pid == null ? 1 : pid.hashCode(), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, canal).setSmallIcon(R.drawable.ic_track).setContentTitle(titulo).setContentText(texto)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(texto)).setContentIntent(pi);
    }

    private PendingIntent orden(String a, Guardia.Emergencia e) {
        Intent i = new Intent(this, GuardiaService.class).setAction(a).putExtra("pid", e.pid).putExtra("id", e.id);
        return PendingIntent.getService(this, (a + e.pid + e.id).hashCode(), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification avisoEmergencia(Guardia.Emergencia e, String mapa) {
        if (e.apoyo()) return base(CANAL_AVISO, e.titulo(), e.detalle() + (mapa.isEmpty() ? "" : " · Mapa: " + mapa), e.pid).setColor(0xFF1D5C86)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(base(CANAL_AVISO, "Piden apoyo en campo", "Desbloquee para ver los datos.", e.pid).setColor(0xFF1D5C86).build())
            .addAction(new NotificationCompat.Action.Builder(0, "Recibido", orden(RECIBIDO, e)).setAuthenticationRequired(true).build()).build();
        // con el teléfono bloqueado no se muestran los datos de la persona
        Notification publica = base(CANAL_ALARMA, "¡Emergencia en campo!", "Desbloquee para ver los datos.", e.pid).setColor(0xFFC21F1F).build();
        return base(CANAL_ALARMA, e.titulo(), e.detalle() + (mapa.isEmpty() ? "" : " · Mapa: " + mapa), e.pid)
            .setPriority(NotificationCompat.PRIORITY_MAX).setCategory(NotificationCompat.CATEGORY_ALARM).setColor(0xFFC21F1F)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(publica).setOngoing(true)
            .addAction(new NotificationCompat.Action.Builder(0, "Recibido, estoy atendiendo", orden(RECIBIDO, e)).setAuthenticationRequired(true).build())
            .addAction(new NotificationCompat.Action.Builder(0, "Silenciar", orden(SILENCIO, e)).build()).build();
    }

    private Notification aviso() {
        File d = TrackArchivo.carpeta(this);
        boolean g = Guardia.config(d).exists(), e = Guardia.cola(d).exists();
        String t = "Tkabi App", x = "Revisando si alguien pide ayuda.";
        try {
            if (e) {
                Properties q = UbicEnvio.leer(Guardia.cola(d));
                boolean ya = "1".equals(q.getProperty("enviada")), ap = Guardia.colaApoyo(q);
                t = (ap ? "Solicitud de apoyo " : "Emergencia ") + (ya ? "enviada" : "SIN ENVIAR");
                x = ya ? "Esperando que el responsable la vea." : "Se sigue intentando cada 20 segundos. Si puede, use SMS" + (ap ? " o la radio." : ", la radio o el 9-1-1.");
            } else if (g) {
                Properties c = UbicEnvio.leer(Guardia.config(d));
                StringBuilder b = new StringBuilder();
                for (String p : Guardia.pids(c)) b.append(b.length() > 0 ? ", " : "").append(c.getProperty("tit." + p, "su mapa"));
                boolean mal = System.currentTimeMillis() - bien > 3 * Guardia.MINUTO;
                t = mal ? "Modo guardia SIN CONEXIÓN" : "Modo guardia activo";
                x = mal ? "No se están recibiendo avisos de: " + b + "." : "Sonará si alguien está en peligro en: " + b + ".";
            }
        } catch (IOException z) {
            // se muestra el texto general
        }
        return base(CANAL, t, x, null).setOngoing(true).setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE).build();
    }

    @Override
    public void onDestroy() {
        pruebaHasta = 0;
        callar();
        if (hilo != null) hilo.quitSafely();
        if (despierto != null && despierto.isHeld()) despierto.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }
}
