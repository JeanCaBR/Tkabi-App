package com.tkabi.app;

import android.content.Context;
import java.io.File;

/** Archivos del track en curso. Los escribe TrackService (otro proceso) y los lee la app. */
final class TrackArchivo {

    private static final long TREINTA_DIAS = 30L * 24 * 60 * 60 * 1000;

    private TrackArchivo() {}

    static File carpeta(Context c) {
        File d = new File(c.getFilesDir(), "tracks");
        d.mkdirs();
        return d;
    }

    static File puntos(Context c, String id) {
        return new File(carpeta(c), id.replaceAll("[^A-Za-z0-9_-]", "_") + ".csv");
    }

    /** Existe mientras el servicio graba; contiene el id del track. */
    static File activo(Context c) {
        return new File(carpeta(c), "activo.txt");
    }

    static void limpiar(Context c) {
        File[] l = carpeta(c).listFiles((d, n) -> n.endsWith(".csv"));
        if (l == null) return;
        for (File f : l) if (System.currentTimeMillis() - f.lastModified() > TREINTA_DIAS) f.delete();
    }
}
