package app.lumen.launcher;

import android.content.Context;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;

/**
 * Shared WebView setup for the launcher and the screensaver. Pages are served from assets/web at
 * https://lumen.local/, app artwork at /banner/&lt;pkg&gt; and /icon/&lt;pkg&gt;; Unsplash photos load from the network.
 */
final class Web {
    static final String HOST = "lumen.local";

    private Web() { }

    static void setup(final Context ctx, final WebView web, final Bridge bridge, String page, final Runnable onReady) {
        web.setBackgroundColor(Color.BLACK);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        if (Build.VERSION.SDK_INT >= 26) web.setDefaultFocusHighlightEnabled(false);
        // Lets chrome://inspect on a computer connected by adb see the launcher's page, for fixing layout on the TV.
        WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings();
        s.setTextZoom(100);              // the TV's font-size setting must not resize the layout
        s.setSupportZoom(false);
        s.setLoadWithOverviewMode(false);
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // settings + caches live in localStorage
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT); // keep Unsplash images in the HTTP cache
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(bridge, "LumenNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) return null; // Unsplash and anything else: normal network load
                String path = u.getPath() == null ? "/" : u.getPath();
                try {
                    if (path.startsWith("/icon/") || path.startsWith("/banner/")) {
                        byte[] png = bridge.image(u.getLastPathSegment(), path.startsWith("/banner/"));
                        if (png == null) return notFound();
                        return new WebResourceResponse("image/png", null, new ByteArrayInputStream(png));
                    }
                    if (path.equals("/img")) {
                        byte[] img = bridge.remoteImage(u.getQueryParameter("u"));
                        if (img == null) return notFound();
                        return new WebResourceResponse(sniff(img), null, new ByteArrayInputStream(img));
                    }
                    if (path.equals("/") || path.isEmpty()) path = "/index.html";
                    if (path.contains("..")) return notFound();
                    InputStream in = ctx.getAssets().open("web" + path);
                    return new WebResourceResponse(mime(path), "utf-8", in);
                } catch (Exception e) {
                    return notFound();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !HOST.equals(req.getUrl().getHost()); // never navigate away from the launcher page
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (onReady != null) onReady.run();
            }
        });
        web.loadUrl("https://" + HOST + "/" + page);
    }

    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    /** Image type from its first bytes (cached files carry no headers). */
    static String sniff(byte[] b) {
        if (b.length > 3 && (b[0] & 0xff) == 0x89 && b[1] == 'P') return "image/png";
        if (b.length > 2 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8) return "image/jpeg";
        if (b.length > 11 && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        if (b.length > 3 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F') return "image/gif";
        return "image/jpeg";
    }

    static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
