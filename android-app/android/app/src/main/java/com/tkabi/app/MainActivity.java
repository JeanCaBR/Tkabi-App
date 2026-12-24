package com.tkabi.app;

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
