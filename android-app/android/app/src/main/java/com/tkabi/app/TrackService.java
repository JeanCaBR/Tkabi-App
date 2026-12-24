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
 * Graba el track con el GPS aunque la pantalla esté bloqueada o se use otra app.
 * Corre en su propio proceso y guarda cada punto en un archivo al recibirlo, así que no depende de la parte web.
 */
public class TrackService extends Service implements LocationListener {

    static final String EXTRA_ID = "id";
    private static final String CANAL = "track";
    private static final int AVISO = 41;
    private static final long CADA_MS = 2000;
    private static final float PRECISION_MAX = 60f;

    private LocationManager gps;
    private PowerManager.WakeLock despierto;
    private String id;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String nuevo = intent == null ? leerActivo() : intent.getStringExtra(EXTRA_ID);
        if (nuevo == null || nuevo.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        id = nuevo;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(AVISO, aviso(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(AVISO, aviso());
            }
            escuchar();
            Files.write(TrackArchivo.activo(this).toPath(), id.getBytes(StandardCharsets.UTF_8));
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
        if (gps != null) return;
        LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, CADA_MS, 0f, this, Looper.getMainLooper());
        gps = lm;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        despierto = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tkabi:track");
        despierto.acquire();
    }

    private Notification aviso() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel(CANAL, "Grabación de track", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Se muestra mientras Tkabi App graba un recorrido con el GPS");
        nm.createNotificationChannel(ch);
        Intent abrir = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_track)
            .setContentTitle("Grabando track")
            .setContentText("El GPS sigue activo. Para pausar o finalizar, abra el mapa.")
            .setContentIntent(pi)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    @Override
    public void onLocationChanged(Location l) {
        if (id == null || !l.hasAccuracy() || l.getAccuracy() > PRECISION_MAX) return;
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
            return f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : null;
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public void onDestroy() {
        if (gps != null) gps.removeUpdates(this);
        if (despierto != null && despierto.isHeld()) despierto.release();
        TrackArchivo.activo(this).delete();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
