package com.tkabi.app;

import android.Manifest;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Properties;
import java.util.UUID;

/** Lo que la parte web de Tkabi le pide a Android: track, archivos, compartir e impresión. */
@CapacitorPlugin(
    name = "TkabiNativo",
    permissions = {
        @Permission(alias = "ubicacion", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "avisos", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class TkabiNativoPlugin extends Plugin {

    private static final int LECTURA_MAX = 256 * 1024;
    private boolean avisosPedidos = false;

    // ---------- track ----------

    @PluginMethod
    public void trackIniciar(PluginCall call) {
        if (getPermissionState("ubicacion") != PermissionState.GRANTED) {
            requestPermissionForAlias("ubicacion", call, "trasUbicacion");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && !avisosPedidos && getPermissionState("avisos") != PermissionState.GRANTED) {
            avisosPedidos = true;
            requestPermissionForAlias("avisos", call, "trasAvisos");
            return;
        }
        arrancar(call);
    }

    @PermissionCallback
    private void trasUbicacion(PluginCall call) {
        if (getPermissionState("ubicacion") == PermissionState.GRANTED) trackIniciar(call);
        else call.reject("Permita la ubicación «precisa» para grabar el track.");
    }

    /** Sin el permiso de avisos el track se graba igual; solo no se ve la notificación. */
    @PermissionCallback
    private void trasAvisos(PluginCall call) {
        arrancar(call);
    }

    private void arrancar(PluginCall call) {
        String id = call.getString("id", "");
        if (id == null || id.isEmpty()) {
            call.reject("Falta el track.");
            return;
        }
        Context c = getContext();
        TrackArchivo.limpiar(c);
        try {
            ContextCompat.startForegroundService(c, new Intent(c, TrackService.class).putExtra(TrackService.EXTRA_ID, id));
        } catch (RuntimeException e) {
            call.reject("Android no permitió iniciar la grabación. Abra la app e intente de nuevo.", e);
            return;
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("optimizada", !pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        call.resolve(r);
    }

    @PluginMethod
    public void trackDetener(PluginCall call) {
        TrackArchivo.activo(getContext()).delete();
        revisarServicio();
        call.resolve();
    }

    /** Si queda algo por hacer (track o ubicación) el servicio sigue; si no, se detiene. */
    private void revisarServicio() {
        Context c = getContext();
        Intent i = new Intent(c, TrackService.class);
        boolean queda = TrackArchivo.activo(c).exists() || UbicEnvio.config(TrackArchivo.carpeta(c)).exists();
        if (!queda) c.stopService(i);
        else try {
            c.startService(i);
        } catch (RuntimeException e) {
            // el servicio lo nota solo en su próxima revisión
        }
    }

    // ---------- ubicación para el responsable del mapa ----------

    @PluginMethod
    public void ubicIniciar(PluginCall call) {
        if (getPermissionState("ubicacion") != PermissionState.GRANTED) {
            requestPermissionForAlias("ubicacion", call, "trasUbicacion2");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && !avisosPedidos && getPermissionState("avisos") != PermissionState.GRANTED) {
            avisosPedidos = true;
            requestPermissionForAlias("avisos", call, "trasAvisos2");
            return;
        }
        Context c = getContext();
        Properties p = new Properties();
        for (String k : new String[] { "pid", "uid", "nom", "org", "titulo", "refresco", "llave" }) p.setProperty(k, String.valueOf(call.getString(k, "")));
        if (!p.getProperty("pid").matches("[A-Za-z0-9_-]{3,120}") || !p.getProperty("uid").matches("[A-Za-z0-9_-]{3,128}") || p.getProperty("refresco").isEmpty()) {
            call.reject("Faltan datos para compartir la ubicación. Vuelva a entrar en su cuenta.");
            return;
        }
        p.setProperty("id", String.valueOf(System.currentTimeMillis()));
        p.setProperty("hasta", String.valueOf(call.getLong("hasta", System.currentTimeMillis() + 12 * 60 * UbicEnvio.MINUTO)));
        try {
            UbicEnvio.escribir(UbicEnvio.config(TrackArchivo.carpeta(c)), p);
            ContextCompat.startForegroundService(c, new Intent(c, TrackService.class));
        } catch (IOException | RuntimeException e) {
            UbicEnvio.borrar(TrackArchivo.carpeta(c));
            call.reject("Android no permitió compartir la ubicación. Intente de nuevo.", e);
            return;
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("optimizada", !pm.isIgnoringBatteryOptimizations(c.getPackageName()));
        call.resolve(r);
    }

    @PermissionCallback
    private void trasUbicacion2(PluginCall call) {
        if (getPermissionState("ubicacion") == PermissionState.GRANTED) ubicIniciar(call);
        else call.reject("Permita la ubicación «precisa» para compartirla.");
    }

    @PermissionCallback
    private void trasAvisos2(PluginCall call) {
        ubicIniciar(call);
    }

    @PluginMethod
    public void ubicDetener(PluginCall call) {
        UbicEnvio.borrar(TrackArchivo.carpeta(getContext()));
        revisarServicio();
        call.resolve();
    }

    @PluginMethod
    public void ubicAhora(PluginCall call) {
        if (UbicEnvio.config(TrackArchivo.carpeta(getContext())).exists()) {
            getContext().startService(new Intent(getContext(), TrackService.class).putExtra(TrackService.EXTRA_AHORA, true));
        }
        call.resolve();
    }

    @PluginMethod
    public void ubicEstado(PluginCall call) {
        File d = TrackArchivo.carpeta(getContext());
        JSObject r = new JSObject();
        boolean activo = UbicEnvio.config(d).exists();
        r.put("activo", activo);
        try {
            Properties c = UbicEnvio.leer(UbicEnvio.config(d)), e = UbicEnvio.leer(UbicEnvio.estado(d));
            if (!activo || c.getProperty("id", "").equals(e.getProperty("id", ""))) {
                r.put("ult", Long.parseLong(e.getProperty("ult", "0")));
                r.put("sin", "1".equals(e.getProperty("sin")));
                r.put("err", e.getProperty("err", ""));
            }
        } catch (IOException | NumberFormatException e) {
            // se está escribiendo: se lee en la próxima consulta
        }
        call.resolve(r);
    }

    /** Detiene la grabación y borra los puntos guardados de todos los tracks. */
    @PluginMethod
    public void trackBorrar(PluginCall call) {
        getContext().stopService(new Intent(getContext(), TrackService.class));
        File[] l = TrackArchivo.carpeta(getContext()).listFiles();
        if (l != null) for (File f : l) f.delete();
        call.resolve();
    }

    /** Devuelve los puntos guardados a partir de «pos» (en bytes); solo líneas completas. */
    @PluginMethod
    public void trackLeer(PluginCall call) {
        Context c = getContext();
        File f = TrackArchivo.puntos(c, call.getString("id", ""));
        long pos = call.getLong("pos", 0L);
        String puntos = "";
        try {
            if (f.exists() && f.length() > pos) {
                try (RandomAccessFile a = new RandomAccessFile(f, "r")) {
                    byte[] b = new byte[(int) Math.min(LECTURA_MAX, a.length() - pos)];
                    a.seek(pos);
                    a.readFully(b);
                    int n = b.length;
                    while (n > 0 && b[n - 1] != '\n') n--;
                    puntos = new String(b, 0, n, StandardCharsets.UTF_8);
                    pos += n;
                }
            }
        } catch (IOException e) {
            call.reject("No se pudo leer el track.", e);
            return;
        }
        LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        JSObject r = new JSObject();
        r.put("puntos", puntos);
        r.put("pos", pos);
        r.put("activo", TrackArchivo.activo(c).exists());
        r.put("gps", lm.isProviderEnabled(LocationManager.GPS_PROVIDER));
        call.resolve(r);
    }

    @PluginMethod
    public void abrirAjustes(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        getActivity().startActivity(i);
        call.resolve();
    }

    // ---------- ingreso con Google ----------

    @PluginMethod
    public void googleEntrar(PluginCall call) {
        Context c = getContext();
        GetSignInWithGoogleOption op = new GetSignInWithGoogleOption.Builder(c.getString(R.string.google_cliente_web)).build();
        GetCredentialRequest pedido = new GetCredentialRequest.Builder().addCredentialOption(op).build();
        CredentialManager.create(c).getCredentialAsync(
            getActivity(),
            pedido,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(c),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse r) {
                    Credential cr = r.getCredential();
                    if (
                        !(cr instanceof CustomCredential) ||
                        !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(cr.getType())
                    ) {
                        call.reject("Google devolvió una credencial no esperada.");
                        return;
                    }
                    try {
                        JSObject o = new JSObject();
                        o.put("token", GoogleIdTokenCredential.createFrom(cr.getData()).getIdToken());
                        call.resolve(o);
                    } catch (RuntimeException e) {
                        call.reject("No se pudo leer la respuesta de Google.");
                    }
                }

                @Override
                public void onError(GetCredentialException e) {
                    if (e instanceof GetCredentialCancellationException) call.reject("Se canceló el ingreso.", "cancelado");
                    else if (e instanceof NoCredentialException) call.reject(
                        "No hay una cuenta de Google disponible en este teléfono, o la app todavía no está registrada en Firebase."
                    );
                    else call.reject("No se pudo entrar con Google (" + e.getMessage() + ").");
                }
            }
        );
    }

    // ---------- permiso de Google Drive (solo los archivos que crea Tkabi) ----------

    private static final String PERMISO_DRIVE = "https://www.googleapis.com/auth/drive.file";
    private ActivityResultLauncher<IntentSenderRequest> ventanaDrive;
    private PluginCall pedidoDrive;
    private ActivityResultLauncher<Intent> ventanaVoz;
    private PluginCall pedidoVoz;

    @Override
    public void load() {
        ventanaVoz = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), (r) -> {
            PluginCall call = pedidoVoz;
            pedidoVoz = null;
            if (call == null) return;
            java.util.ArrayList<String> l = r.getData() == null ? null : r.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            JSObject o = new JSObject();
            o.put("texto", l == null || l.isEmpty() ? "" : l.get(0));
            call.resolve(o);
        });
        ventanaDrive = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), (r) -> {
            PluginCall call = pedidoDrive;
            pedidoDrive = null;
            if (call == null) return;
            try {
                entregarDrive(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(r.getData()));
            } catch (ApiException e) {
                if (e.getStatusCode() == 16 || e.getStatusCode() == 12501) call.reject("Se canceló el permiso de Google.", "cancelado");
                else call.reject("No se pudo conectar con Google Drive (" + e.getStatusCode() + ").", "google");
            }
        });
    }

    /* ---------- modo guardia y envío de emergencias (GuardiaService) ---------- */
    private boolean pedirAvisos(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || avisosPedidos || getPermissionState("avisos") == PermissionState.GRANTED) return false;
        avisosPedidos = true;
        requestPermissionForAlias("avisos", call, "trasAvisosG");
        return true;
    }

    @PermissionCallback
    private void trasAvisosG(PluginCall call) {
        guardiaIniciar(call);
    }

    private void ordenGuardia(String accion) {
        ContextCompat.startForegroundService(getContext(), new Intent(getContext(), GuardiaService.class).setAction(accion));
    }

    private static boolean datosOk(PluginCall call) {
        return call.getString("pid", "").matches("[A-Za-z0-9_-]{3,120}") && !call.getString("refresco", "").isEmpty() && !call.getString("llave", "").isEmpty();
    }

    @PluginMethod
    public void guardiaIniciar(PluginCall call) {
        if (pedirAvisos(call)) return;
        Context c = getContext();
        if (!androidx.core.app.NotificationManagerCompat.from(c).areNotificationsEnabled()) {
            call.reject("Permita las notificaciones de Tkabi App en los ajustes del teléfono. Sin ellas no puede avisarle.");
            return;
        }
        if (!datosOk(call)) {
            call.reject("Vuelva a entrar en su cuenta para activarlo.");
            return;
        }
        File d = TrackArchivo.carpeta(c);
        String pid = call.getString("pid", "");
        try {
            Properties p = Guardia.config(d).exists() ? UbicEnvio.leer(Guardia.config(d)) : new Properties();
            if (!call.getString("uid", "").equals(p.getProperty("uid", ""))) p = new Properties();
            java.util.List<String> l = Guardia.pids(p);
            if (!l.contains(pid)) l.add(pid);
            if (l.size() > 5) {
                call.reject("Puede estar de guardia en 5 mapas a la vez. Desactive uno.");
                return;
            }
            p.setProperty("pids", String.join(",", l));
            p.setProperty("tit." + pid, call.getString("titulo", ""));
            for (String k : new String[] { "uid", "refresco", "llave" }) p.setProperty(k, call.getString(k, ""));
            p.setProperty("id", String.valueOf(System.currentTimeMillis()));
            p.setProperty("hasta", String.valueOf(System.currentTimeMillis() + 24 * 60 * Guardia.MINUTO));
            UbicEnvio.escribir(Guardia.config(d), p);
            ordenGuardia("");
        } catch (IOException | RuntimeException e) {
            Guardia.config(d).delete();
            call.reject("Android no permitió activar el modo guardia. Intente de nuevo.", e);
            return;
        }
        JSObject r = new JSObject();
        r.put("optimizada", !((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName()));
        call.resolve(r);
    }

    /** Con «pid» deja de vigilar ese mapa; sin él, todos. */
    @PluginMethod
    public void guardiaDetener(PluginCall call) {
        File d = TrackArchivo.carpeta(getContext());
        String pid = call.getString("pid", "");
        if (Guardia.config(d).exists()) {
            try {
                Properties p = UbicEnvio.leer(Guardia.config(d));
                java.util.List<String> l = Guardia.pids(p);
                l.remove(pid);
                if (pid.isEmpty() || l.isEmpty()) Guardia.config(d).delete();
                else {
                    p.setProperty("pids", String.join(",", l));
                    UbicEnvio.escribir(Guardia.config(d), p);
                }
                ordenGuardia("");
            } catch (IOException | RuntimeException e) {
                Guardia.config(d).delete();
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void guardiaEstado(PluginCall call) {
        File d = TrackArchivo.carpeta(getContext());
        JSObject r = new JSObject();
        try {
            r.put("pids", Guardia.config(d).exists() ? UbicEnvio.leer(Guardia.config(d)).getProperty("pids", "") : "");
        } catch (IOException e) {
            r.put("pids", "");
        }
        try {
            r.put("ult", Guardia.estado(d).exists() ? Guardia.num(UbicEnvio.leer(Guardia.estado(d)), "ult") : 0);
        } catch (IOException e) {
            r.put("ult", 0);
        }
        r.put("avisos", problemaAvisos());
        r.put("optimizada", !((PowerManager) getContext().getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    /** Qué impide que el teléfono muestre o haga sonar una emergencia: «app», «canal», «molestar» o nada. */
    private String problemaAvisos() {
        android.app.NotificationManager nm = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (!nm.areNotificationsEnabled()) return "app";
        android.app.NotificationChannel c = nm.getNotificationChannel(GuardiaService.CANAL_ALARMA);
        if (c != null && c.getImportance() < android.app.NotificationManager.IMPORTANCE_HIGH) return "canal";
        int f = nm.getCurrentInterruptionFilter();
        return f == android.app.NotificationManager.INTERRUPTION_FILTER_ALL || f == android.app.NotificationManager.INTERRUPTION_FILTER_UNKNOWN ? "" : "molestar";
    }

    /** Ajustes de notificaciones de esta app. */
    @PluginMethod
    public void ajustesAvisos(PluginCall call) {
        getContext().startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }

    @PluginMethod
    public void guardiaOrden(PluginCall call) {
        String o = call.getString("orden", "");
        File d = TrackArchivo.carpeta(getContext());
        // «prueba» suena 5 segundos aunque la guardia no esté activa
        if (o.equals(GuardiaService.PRUEBA) || Guardia.config(d).exists()) {
            try {
                ordenGuardia(o);
            } catch (RuntimeException e) {
                call.reject("Android no lo permitió. Intente de nuevo.", e);
                return;
            }
        }
        call.resolve();
    }

    /** Deja la emergencia en manos del servicio, que insiste aunque se cierre el mapa. */
    @PluginMethod
    public void emerEncolar(PluginCall call) {
        // no se piden permisos aquí: nada debe atravesarse mientras alguien pide ayuda
        File d = TrackArchivo.carpeta(getContext());
        if (!datosOk(call) || !call.getString("eid", "").matches("[A-Za-z0-9-]{3,128}_[0-9]{1,2}")) {
            call.reject("Faltan datos.");
            return;
        }
        Properties p = new Properties();
        for (String k : new String[] { "pid", "eid", "tl", "cuerpo", "refresco", "llave" }) p.setProperty(k, call.getString(k, ""));
        p.setProperty("id", String.valueOf(System.currentTimeMillis()));
        p.setProperty("hasta", String.valueOf(System.currentTimeMillis() + 12 * 60 * Guardia.MINUTO));
        try {
            UbicEnvio.escribir(Guardia.cola(d), p);
            ordenGuardia("");
        } catch (IOException | RuntimeException e) {
            Guardia.cola(d).delete();
            call.reject("Android no lo permitió.", e);
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void emerEstado(PluginCall call) {
        File f = Guardia.cola(TrackArchivo.carpeta(getContext()));
        JSObject r = new JSObject();
        try {
            Properties p = f.exists() ? UbicEnvio.leer(f) : new Properties();
            r.put("eid", p.getProperty("eid", ""));
            r.put("tl", p.getProperty("tl", ""));
            r.put("enviada", "1".equals(p.getProperty("enviada")));
        } catch (IOException e) {
            r.put("eid", "");
        }
        call.resolve(r);
    }

    @PluginMethod
    public void emerQuitar(PluginCall call) {
        File f = Guardia.cola(TrackArchivo.carpeta(getContext()));
        if (f.exists()) {
            f.delete();
            try {
                ordenGuardia("");
            } catch (RuntimeException e) {
                // el servicio lo nota en su próxima vuelta
            }
        }
        call.resolve();
    }

    /** Abre la ventana de dictado del teléfono y devuelve el texto. El micrófono lo usa esa ventana, no Tkabi. */
    @PluginMethod
    public void dictar(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CR")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Diga qué pasó");
        if (pedidoVoz != null) pedidoVoz.reject("Se canceló el dictado.");
        pedidoVoz = call;
        try {
            ventanaVoz.launch(i);
        } catch (ActivityNotFoundException e) {
            pedidoVoz = null;
            call.reject("Este teléfono no tiene dictado. Escriba el detalle o use el micrófono del teclado.");
        }
    }

    /** Sin «interactivo» no muestra nada: si falta el permiso, responde «sinpermiso». */
    @PluginMethod
    public void driveToken(PluginCall call) {
        boolean interactivo = Boolean.TRUE.equals(call.getBoolean("interactivo", false));
        AuthorizationRequest pedido = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(PERMISO_DRIVE)))
            .build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(pedido)
            .addOnSuccessListener((r) -> {
                if (!r.hasResolution()) {
                    entregarDrive(call, r);
                } else if (!interactivo || r.getPendingIntent() == null) {
                    call.reject("Falta el permiso de Google Drive.", "sinpermiso");
                } else {
                    if (pedidoDrive != null) pedidoDrive.reject("Se canceló el permiso de Google.", "cancelado");
                    pedidoDrive = call;
                    ventanaDrive.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                }
            })
            .addOnFailureListener((e) -> {
                int c = e instanceof ApiException ? ((ApiException) e).getStatusCode() : -1;
                if (c == 7) call.reject("Sin internet.", "red");
                else call.reject("No se pudo conectar con Google Drive (" + c + ").", "google");
            });
    }

    private void entregarDrive(PluginCall call, AuthorizationResult r) {
        if (r.getAccessToken() == null || !r.getGrantedScopes().contains(PERMISO_DRIVE)) {
            call.reject("Google no dio el permiso para guardar en Drive.", "cancelado");
            return;
        }
        JSObject o = new JSObject();
        o.put("token", r.getAccessToken());
        call.resolve(o);
    }

    /** Android guarda el permiso temporal; se descarta cuando Google ya no lo acepta. */
    @PluginMethod
    public void driveOlvidar(PluginCall call) {
        String t = call.getString("token", "");
        new Thread(() -> {
            try {
                GoogleAuthUtil.clearToken(getContext(), t);
            } catch (Exception e) {
                // ya no servía
            }
            call.resolve();
        }).start();
    }

    // ---------- archivos ----------

    private File salida() {
        return new File(getContext().getCacheDir(), "salida");
    }

    /** «ref» es «carpeta/nombre» dentro de la carpeta temporal; no se acepta ninguna otra ruta. */
    private File deRef(String ref) throws IOException {
        File f = new File(salida(), ref == null ? "" : ref).getCanonicalFile();
        if (!f.getPath().startsWith(salida().getCanonicalPath() + File.separator) || !f.isFile()) throw new IOException("Archivo no válido");
        return f;
    }

    @PluginMethod
    public void archivoCrear(PluginCall call) {
        String nombre = call.getString("nombre", "archivo").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-").trim();
        if (nombre.isEmpty() || nombre.startsWith(".")) nombre = "archivo" + nombre;
        try {
            borrarViejos();
            String dir = UUID.randomUUID().toString();
            File d = new File(salida(), dir);
            if (!d.mkdirs() || !new File(d, nombre).createNewFile()) throw new IOException("Sin espacio");
            JSObject r = new JSObject();
            r.put("ref", dir + "/" + nombre);
            call.resolve(r);
        } catch (IOException e) {
            call.reject("No se pudo crear el archivo.", e);
        }
    }

    private void borrarViejos() {
        File[] l = salida().listFiles();
        if (l == null) return;
        for (File d : l) {
            if (System.currentTimeMillis() - d.lastModified() < 24L * 60 * 60 * 1000) continue;
            File[] h = d.listFiles();
            if (h != null) for (File f : h) f.delete();
            d.delete();
        }
    }

    @PluginMethod
    public void archivoAgregar(PluginCall call) {
        try (FileOutputStream o = new FileOutputStream(deRef(call.getString("ref")), true)) {
            o.write(Base64.decode(call.getString("datos", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("No se pudo escribir el archivo.", e);
        }
    }

    @PluginMethod
    public void archivoGuardar(PluginCall call) {
        try {
            File f = deRef(call.getString("ref"));
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                // Android 8 y 9: se abre el menú de compartir para elegir dónde guardarlo, sin pedir permiso de almacenamiento
                ArrayList<Uri> l = new ArrayList<>();
                l.add(uri(f));
                enviar(l, f.getName(), "");
                call.resolve();
                return;
            }
            ContentResolver cr = getContext().getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
            // tipo genérico: así Android respeta la extensión (.kml, .gpkg, .tkabi…) y no le agrega otra
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Tkabi");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new IOException("Descargas no disponible");
            try (OutputStream o = cr.openOutputStream(u)) {
                if (o == null) throw new IOException("Descargas no disponible");
                Files.copy(f.toPath(), o);
            } catch (IOException e) {
                cr.delete(u, null, null);
                throw e;
            }
            v.clear();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(u, v, null, null);
            String nombre = f.getName();
            getActivity().runOnUiThread(() ->
                Toast.makeText(getContext(), "Guardado en Descargas/Tkabi: " + nombre, Toast.LENGTH_LONG).show()
            );
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("No se pudo guardar en Descargas.", e);
        }
    }

    // ---------- compartir ----------

    private Uri uri(File f) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
    }

    @PluginMethod
    public void compartir(PluginCall call) {
        try {
            ArrayList<Uri> l = new ArrayList<>();
            JSArray refs = call.getArray("refs", new JSArray());
            for (int i = 0; i < refs.length(); i++) l.add(uri(deRef(refs.optString(i))));
            enviar(l, call.getString("titulo", ""), call.getString("texto", ""));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("No se pudo compartir.", e);
        }
    }

    private void enviar(ArrayList<Uri> archivos, String titulo, String texto) {
        Intent i = new Intent(archivos.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
        i.setType(archivos.isEmpty() ? "text/plain" : archivos.size() > 1 ? "*/*" : tipo(archivos.get(0)));
        i.putExtra(Intent.EXTRA_SUBJECT, titulo);
        if (texto != null && !texto.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, texto);
        if (archivos.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, archivos);
        else if (!archivos.isEmpty()) i.putExtra(Intent.EXTRA_STREAM, archivos.get(0));
        if (!archivos.isEmpty()) {
            ClipData cd = ClipData.newRawUri("", archivos.get(0));
            for (int k = 1; k < archivos.size(); k++) cd.addItem(new ClipData.Item(archivos.get(k)));
            i.setClipData(cd);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        getActivity().startActivity(Intent.createChooser(i, titulo));
    }

    private static String tipo(Uri u) {
        String n = u.getLastPathSegment();
        String ext = n == null ? "" : n.substring(n.lastIndexOf('.') + 1).toLowerCase();
        String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return m == null ? "application/octet-stream" : m;
    }

    // ---------- PDF ----------

    /** Abre la ventana de impresión de Android, que incluye «Guardar como PDF». Responde al cerrarse. */
    @PluginMethod
    public void imprimir(PluginCall call) {
        String t = call.getString("titulo", "Tkabi").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-");
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter web = getBridge().getWebView().createPrintDocumentAdapter(t);
                pm.print(t, new AlTerminar(web, call), new PrintAttributes.Builder().build());
            } catch (RuntimeException e) {
                call.reject("No se pudo preparar el PDF.", e);
            }
        });
    }

    private static class AlTerminar extends PrintDocumentAdapter {

        private final PrintDocumentAdapter web;
        private final PluginCall call;

        AlTerminar(PrintDocumentAdapter web, PluginCall call) {
            this.web = web;
            this.call = call;
        }

        @Override
        public void onStart() {
            web.onStart();
        }

        @Override
        public void onLayout(PrintAttributes a, PrintAttributes n, CancellationSignal s, LayoutResultCallback cb, Bundle extras) {
            web.onLayout(a, n, s, cb, extras);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal s, WriteResultCallback cb) {
            web.onWrite(pages, destination, s, cb);
        }

        @Override
        public void onFinish() {
            web.onFinish();
            call.resolve();
        }
    }
}
