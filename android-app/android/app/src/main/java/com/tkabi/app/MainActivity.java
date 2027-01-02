package com.tkabi.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    private boolean lista = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TkabiNativoPlugin.class);
        super.onCreate(savedInstanceState);
        final Bridge b = getBridge();
        if (b == null) return;

        b.setWebViewClient(new Cliente(b));
        ServiceWorkerController.getInstance().setServiceWorkerClient(
            new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return b.getLocalServer().shouldInterceptRequest(conIndex(b, request));
                }
            }
        );

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    b.getWebView().evaluateJavascript("!!(window.TKNativo&&TKNativo.atras())", r -> {
                        if (!"true".equals(r)) moveTaskToBack(true);
                    });
                }
            }
        );

        lista = true;
        if (savedInstanceState == null) abrirEnlace(getIntent());
    }

    /** La app ya estaba abierta y se tocó un enlace o se escaneó un QR de Tkabi. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (lista) abrirEnlace(intent);
    }

    private static final String ANTERIOR = "jeancabr.github.io";

    private void abrirEnlace(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction())) return;
        // al volver desde «apps recientes» Android repite el último enlace: no se abre otra vez
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        Uri u = i.getData();
        Bridge b = getBridge();
        if (u == null || b == null || !"https".equals(u.getScheme()) || u.getHost() == null || u.getPath() == null) return;
        String p = u.getPath();
        // los QR y enlaces de la dirección anterior abren la misma página en la oficial
        if (ANTERIOR.equalsIgnoreCase(u.getHost())) {
            if (!p.startsWith("/Tkabi-App/")) return;
            p = p.substring("/Tkabi-App".length());
        } else if (!b.getHost().equalsIgnoreCase(u.getHost())) return;
        if (p.isEmpty()) p = "/";
        if (!(p.equals("/") || p.startsWith("/ver/"))) return;
        b.getWebView().loadUrl(u.buildUpon().authority(b.getHost()).path(p).build().toString());
    }

    /** Cada herramienta vive en su carpeta: «…/mapa/» debe abrir «…/mapa/index.html». */
    private static WebResourceRequest conIndex(Bridge b, WebResourceRequest r) {
        Uri u = r.getUrl();
        String p = u.getPath();
        if (p == null || !p.endsWith("/") || p.equals("/") || !b.getHost().equalsIgnoreCase(u.getHost())) return r;
        final Uri nueva = u.buildUpon().path(p + "index.html").build();
        return new WebResourceRequest() {
            @Override
            public Uri getUrl() {
                return nueva;
            }

            @Override
            public boolean isForMainFrame() {
                return r.isForMainFrame();
            }

            @Override
            public boolean isRedirect() {
                return r.isRedirect();
            }

            @Override
            public boolean hasGesture() {
                return r.hasGesture();
            }

            @Override
            public String getMethod() {
                return r.getMethod();
            }

            @Override
            public Map<String, String> getRequestHeaders() {
                return r.getRequestHeaders();
            }
        };
    }

    private class Cliente extends BridgeWebViewClient {

        private final Bridge b;

        Cliente(Bridge b) {
            super(b);
            this.b = b;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return super.shouldInterceptRequest(view, conIndex(b, request));
        }

        /** Si Android cierra el componente web por falta de memoria, se vuelve a abrir la pantalla en vez de cerrar la app. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }
    }
}
