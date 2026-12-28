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
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;

/**
 * Graba el track con el GPS aunque la pantalla esté bloqueada o se use otra app, y envía la ubicación al responsable del
 * mapa si la persona lo activó (UbicEnvio). Las dos cosas pueden ir juntas o por separado; termina cuando no queda ninguna.
 * Corre en su propio proceso y guarda cada punto en un archivo al recibirlo, así que no depende de la parte web.
 */
public class TrackService extends Service implements LocationListener {

    static final String EXTRA_ID = "id";
    static final String EXTRA_AHORA = "ahora";
    private static final String CANAL = "track";
    private static final int AVISO = 41;
    private static final long CADA_MS = 2000;
    private static final long CADA_UBIC_MS = 15000;
    private static final float PRECISION_MAX = 60f;

    private LocationManager gps;
    private PowerManager.WakeLock despierto;
    private String id;
    private long cada = 0;
    private volatile UbicEnvio ubic;
    private HandlerThread hilo;
    private Handler red;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String nuevo = intent == null ? null : intent.getStringExtra(EXTRA_ID);
        id = nuevo == null || nuevo.isEmpty() ? leerActivo() : nuevo;
        prepararUbic(intent != null && intent.getBooleanExtra(EXTRA_AHORA, false));
        if (id == null && ubic == null) {
            // Android exige mostrar el aviso aunque el servicio termine enseguida
            try {
                startForeground(AVISO, aviso());
            } catch (RuntimeException e) {
                Log.w("Tkabi", "Sin aviso", e);
            }
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(AVISO, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(AVISO, aviso());
            }
            escuchar();
            if (id != null) Files.write(TrackArchivo.activo(this).toPath(), id.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            // sin permiso de ubicación, o Android no permite reanudar en segundo plano: la app lo reintenta al abrirse
            Log.e("Tkabi", "No se pudo grabar el track", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @SuppressLint({ "MissingPermission", "WakelockTimeout" })
    private void escuchar() {
        long c = id != null ? CADA_MS : CADA_UBIC_MS;
        if (gps != null && c == cada) return;
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, c, 0f, this, Looper.getMainLooper());
        gps = lm;
        cada = c;
        if (despierto != null) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        despierto = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tkabi:track");
        despierto.acquire();
    }

    /** Lee si hay que enviar la ubicación; el envío va en su propio hilo. */
    private void prepararUbic(boolean ahora) {
        File d = TrackArchivo.carpeta(this);
        if (!UbicEnvio.config(d).exists()) {
            ubic = null;
            return;
        }
        try {
            String nuevo = UbicEnvio.leer(UbicEnvio.config(d)).getProperty("id", "");
            if (ubic == null || !nuevo.equals(ubic.c.getProperty("id"))) ubic = new UbicEnvio(d);
        } catch (IOException | RuntimeException e) {
            Log.e("Tkabi", "No se pudo preparar el envío de la ubicación", e);
            UbicEnvio.borrar(d);
            ubic = null;
            return;
        }
        if (ahora) ubic.ahora = true;
        if (hilo == null) {
            hilo = new HandlerThread("ubic");
            hilo.start();
            red = new Handler(hilo.getLooper());
        }
        red.removeCallbacksAndMessages(null);
        red.post(this::revisarUbic);
    }

    private void revisarUbic() {
        UbicEnvio u = ubic;
        if (u == null) return;
        long n = System.currentTimeMillis();
        boolean sigue = UbicEnvio.config(TrackArchivo.carpeta(this)).exists() && !u.vencido(n);
        if (sigue && u.toca(n)) sigue = u.enviar() != UbicEnvio.FIN;
        if (sigue) {
            red.postDelayed(this::revisarUbic, 10_000);
            return;
        }
        new Handler(Looper.getMainLooper()).post(() -> {
            if (ubic != u) return;
            ubic = null;
            UbicEnvio.borrar(TrackArchivo.carpeta(this));
            if (id == null) stopSelf();
            else {
                escuchar();
                ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(AVISO, aviso());
            }
        });
    }

    private Notification aviso() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel(CANAL, "Track y ubicación", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Se muestra mientras Tkabi App graba un recorrido o comparte su ubicación");
        nm.createNotificationChannel(ch);
        Intent abrir = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        UbicEnvio u = ubic;
        String para = u == null ? "" : "El responsable de «" + u.c.getProperty("titulo", "") + "» recibe su ubicación. Para detenerla, abra el mapa.";
        String texto = u == null ? "El GPS sigue activo. Para pausar o finalizar, abra el mapa." : para;
        return new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_track)
            .setContentTitle(u == null ? "Grabando track" : id == null ? "Compartiendo su ubicación" : "Grabando track y compartiendo su ubicación")
            .setContentText(texto)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(texto))
            .setContentIntent(pi)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    @Override
    public void onLocationChanged(Location l) {
        if (!l.hasAccuracy()) return;
        UbicEnvio u = ubic;
        if (u != null) u.punto(l.getLatitude(), l.getLongitude(), l.getTime(), l.getAccuracy());
        if (id == null || l.getAccuracy() > PRECISION_MAX) return;
        String linea = String.format(Locale.US, "%.7f,%.7f,%d,%.1f\n", l.getLatitude(), l.getLongitude(), l.getTime(), l.getAccuracy());
        try (FileOutputStream o = new FileOutputStream(TrackArchivo.puntos(this, id), true)) {
            o.write(linea.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            Log.e("Tkabi", "No se pudo guardar el punto", e);
        }
    }

    // En Android 10 y anteriores estos métodos no tienen versión por defecto y deben existir.
    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}

    @Override
    @SuppressWarnings("deprecation")
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    private String leerActivo() {
        File f = TrackArchivo.activo(this);
        try {
            String s = f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim() : "";
            return s.isEmpty() ? null : s;
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public void onDestroy() {
        if (gps != null) gps.removeUpdates(this);
        if (despierto != null && despierto.isHeld()) despierto.release();
        if (hilo != null) hilo.quitSafely();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
