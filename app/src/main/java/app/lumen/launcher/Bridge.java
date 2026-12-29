package app.lumen.launcher;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Handler;
import android.os.Looper;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebView;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.hardware.BatteryState;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.InputDevice;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** window.LumenNative: everything the launcher and screensaver pages ask of Android. */
public class Bridge {

    private static final int MICROSOFT_VENDOR_ID = 0x045E;

    private final Context act;          // the launcher Activity, or the screensaver service
    private final WebView web;
    private final PackageManager pm;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, byte[]> images = new ConcurrentHashMap<>();

    Bridge(Context ctx, WebView web) {
        this.act = ctx;
        this.web = web;
        this.pm = ctx.getPackageManager();
    }

    // ------------------------------------------------------------------ apps

    @JavascriptInterface
    public String apps() {
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        String[] cats = { Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER };
        for (String cat : cats) {
            List<ResolveInfo> list = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(cat), 0);
            for (ResolveInfo ri : list) {
                String pkg = ri.activityInfo.packageName;
                if (pkg.equals(act.getPackageName()) || !seen.add(pkg)) continue;
                try {
                    JSONObject o = new JSONObject();
                    o.put("pkg", pkg);
                    o.put("label", String.valueOf(ri.loadLabel(pm)));
                    o.put("banner", ri.activityInfo.banner != 0 || ri.activityInfo.applicationInfo.banner != 0);
                    out.put(o);
                } catch (Exception ignored) { }
            }
        }
        return out.toString();
    }

    private Intent launchIntent(String pkg) {
        Intent i = pm.getLeanbackLaunchIntentForPackage(pkg);
        if (i == null) i = pm.getLaunchIntentForPackage(pkg);
        return i;
    }

    @JavascriptInterface
    public String launch(String pkg) {
        final Intent i = launchIntent(pkg);
        if (i == null) return "missing";
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        start(i);
        return "ok";
    }

    @JavascriptInterface
    public void openStore(String pkg) {
        Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
        market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (market.resolveActivity(pm) != null) { start(market); return; }
        Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
        web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        start(web);
    }

    @JavascriptInterface
    public void openSettings() {
        start(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @JavascriptInterface
    public void openBluetooth() {
        main.post(new Runnable() {
            @Override public void run() {
                try { act.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (ActivityNotFoundException | SecurityException e) {
                    try { act.startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
                }
            }
        });
    }

    @JavascriptInterface
    public void appInfo(String pkg) {
        start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @JavascriptInterface
    public void openHomeSettings() {
        start(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @JavascriptInterface
    public void openScreensaverSettings() {
        Intent i = new Intent(Settings.ACTION_DREAM_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (i.resolveActivity(pm) == null) i = new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        start(i);
    }

    private void start(final Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        main.post(new Runnable() {
            @Override public void run() {
                try { act.startActivity(i); } catch (ActivityNotFoundException | SecurityException ignored) { }
            }
        });
    }

    // ------------------------------------------------------------------ Unsplash

    /** Access key baked in at build time (UNSPLASH_ACCESS_KEY); the page may override it in its settings. */
    @JavascriptInterface
    public String unsplashKey() {
        return BuildConfig.UNSPLASH_ACCESS_KEY;
    }

    /**
     * GET https://api.unsplash.com{path} with the access key, off the UI thread. The answer comes back as
     * window.__lumenDone(id, status, body). Only the Unsplash API host can be reached this way.
     */
    @JavascriptInterface
    public void api(final int id, final String path, final String key) {
        new Thread(new Runnable() {
            @Override public void run() {
                int status = 0;
                String body = "";
                HttpURLConnection c = null;
                try {
                    if (path == null || !path.startsWith("/") || path.startsWith("//")) throw new IllegalArgumentException("path");
                    c = (HttpURLConnection) new URL("https://api.unsplash.com" + path).openConnection();
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setRequestProperty("Authorization", "Client-ID " + (key == null ? "" : key));
                    c.setRequestProperty("Accept-Version", "v1");
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) body = readAll(in);
                } catch (Exception e) {
                    status = 0;
                } finally {
                    if (c != null) c.disconnect();
                }
                final String js = "window.__lumenDone&&__lumenDone(" + id + "," + status + "," + JSONObject.quote(body) + ")";
                main.post(new Runnable() {
                    @Override public void run() { web.evaluateJavascript(js, null); }
                });
            }
        }, "unsplash").start();
    }

    private static String readAll(InputStream in) throws java.io.IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 4_000_000) break;
            }
            return out.toString("UTF-8");
        } finally {
            in.close();
        }
    }

    // ------------------------------------------------------------------ web requests (Trakt, ONYX Sync, AI)

    /** The only hosts the page may reach through request(). */
    static final String ONYX_SYNC_HOST = "oqxkqxakgyyolthreuod.supabase.co";
    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList("api.unsplash.com", "api.trakt.tv", "auth.trakt.tv", "api.themoviedb.org", ONYX_SYNC_HOST));

    /**
     * spec = {host, method, path, headers:{}, body}. Answers window.__lumenDone(id, status, body).
     * Done here rather than with fetch() so there are no CORS rules to fight and keys stay out of URLs.
     */
    @JavascriptInterface
    public void request(final int id, final String specJson) {
        new Thread(new Runnable() {
            @Override public void run() {
                int status = 0;
                String body = "";
                HttpURLConnection c = null;
                try {
                    JSONObject spec = new JSONObject(specJson);
                    String host = spec.getString("host");
                    String path = spec.optString("path", "/");
                    String method = spec.optString("method", "GET").toUpperCase(java.util.Locale.ROOT);
                    if (!HOSTS.contains(host) || !path.startsWith("/") || path.startsWith("//")) throw new IllegalArgumentException("host");
                    if (!Arrays.asList("GET", "POST", "DELETE").contains(method)) throw new IllegalArgumentException("method");
                    c = (HttpURLConnection) new URL("https://" + host + path).openConnection();
                    c.setRequestMethod(method);
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "Lumen/" + BuildConfig.VERSION_NAME + " (Android TV)");
                    JSONObject h = spec.optJSONObject("headers");
                    if (h != null) {
                        java.util.Iterator<String> keys = h.keys();
                        while (keys.hasNext()) { String k = keys.next(); c.setRequestProperty(k, h.getString(k)); }
                    }
                    String b = spec.has("body") && !spec.isNull("body") ? spec.getString("body") : null;
                    if (b != null) {
                        c.setDoOutput(true);
                        if (c.getRequestProperty("Content-Type") == null) c.setRequestProperty("Content-Type", "application/json");
                        try (OutputStream os = c.getOutputStream()) { os.write(b.getBytes(StandardCharsets.UTF_8)); }
                    }
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) body = readAll(in);
                } catch (Exception e) {
                    status = 0;
                } finally {
                    if (c != null) c.disconnect();
                }
                final String js = "window.__lumenDone&&__lumenDone(" + id + "," + status + "," + JSONObject.quote(body) + ")";
                main.post(new Runnable() {
                    @Override public void run() { web.evaluateJavascript(js, null); }
                });
            }
        }, "lumen-request").start();
    }

    /** Trakt app credentials from the build: TRAKT_CLIENT_ID (needed) and TRAKT_CLIENT_SECRET (only older apps have one). */
    @JavascriptInterface
    public String trakt() {
        try {
            return new JSONObject().put("id", BuildConfig.TRAKT_CLIENT_ID).put("secret", BuildConfig.TRAKT_CLIENT_SECRET).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    // ------------------------------------------------------------------ artwork cache

    /**
     * Poster or backdrop from the network, cached on disk: Trakt asks apps not to hotlink its images, and
     * ONYX's provider posters are often plain http, which a secure page can't load. Served at /img?u=…
     */
    byte[] remoteImage(String url) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return null;
        File dir = new File(act.getCacheDir(), "art");
        if (!dir.isDirectory() && !dir.mkdirs()) return null;
        File f = new File(dir, sha1(url));
        try {
            if (f.isFile() && f.length() > 0) {
                f.setLastModified(System.currentTimeMillis());
                return readFile(f);
            }
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", "Lumen/" + BuildConfig.VERSION_NAME + " (Android TV)");
            try {
                if (c.getResponseCode() != 200) return null;
                String type = c.getContentType();
                if (type != null && !type.startsWith("image/")) return null;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        if (out.size() > 4_000_000) return null;
                    }
                }
                byte[] bytes = out.toByteArray();
                try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(bytes); }
                trimCache(dir);
                return bytes;
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            return null;
        }
    }

    private static void trimCache(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        long total = 0;
        for (File x : files) total += x.length();
        if (total < 120L * 1024 * 1024) return;
        Arrays.sort(files, new java.util.Comparator<File>() {
            @Override public int compare(File a, File b) { return Long.compare(a.lastModified(), b.lastModified()); }
        });
        for (File x : files) {
            if (total < 90L * 1024 * 1024) break;
            total -= x.length();
            x.delete();
        }
    }

    private static byte[] readFile(File f) throws java.io.IOException {
        try (InputStream in = new java.io.FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static String sha1(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }

    // ------------------------------------------------------------------ ONYX

    static final String ONYX = "tv.onyx.app";

    /**
     * Open ONYX at a film or episode (resumes), a series page, or a search. Needs ONYX with the
     * tv.onyx.app.action.OPEN intent (ONYX PR #88); an older ONYX just opens. → "ok", "old" or "missing".
     */
    @JavascriptInterface
    public String openOnyx(String itemJson, String query) {
        Intent i = new Intent("tv.onyx.app.action.OPEN").setPackage(ONYX).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (itemJson != null && !itemJson.isEmpty()) i.putExtra("item", itemJson);
        if (query != null && !query.isEmpty()) i.putExtra("query", query);
        if (i.resolveActivity(pm) != null) { start(i); return "ok"; }
        return "ok".equals(launch(ONYX)) ? "old" : "missing";
    }

    // ------------------------------------------------------------------ set up from your phone

    private PhoneServer phone;

    /** Starts the phone setup page → {url, pin} or {} without a network. Saves arrive as LumenEvent('phone'). */
    @JavascriptInterface
    public String phoneStart() {
        phoneStop();
        try {
            String html = readAsset("web/phone.html");
            phone = new PhoneServer(html, new PhoneServer.Listener() {
                @Override public void onSave(JSONObject v) {
                    final String js = "window.LumenPhone&&LumenPhone(" + v.toString() + ")";
                    main.post(new Runnable() { @Override public void run() { web.evaluateJavascript(js, null); } });
                }
            });
            String url = phone.start();
            if (url == null) return "{}";
            return new JSONObject().put("url", url).put("pin", phone.pin).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @JavascriptInterface
    public void phoneStop() {
        if (phone != null) { phone.stop(); phone = null; }
    }

    private String readAsset(String path) throws java.io.IOException {
        try (InputStream in = act.getAssets().open(path)) { return readAll(in); }
    }

    // ------------------------------------------------------------------ text entry

    /**
     * Typing goes into a real Android text box in a small dialog, not the web page: the TV keyboard works
     * reliably with a native box (the page's own input lost the keyboard straight away). Each change is
     * passed to the page as LumenText(id, text, false), and Search/OK as LumenText(id, text, true).
     */
    @JavascriptInterface
    public String textInput(final String id, final String title, final String value) {
        if (!(act instanceof Activity)) return "no";
        main.post(new Runnable() {
            @Override public void run() {
                final Activity a = (Activity) act;
                if (a.isFinishing()) return;
                final EditText box = new EditText(a);
                box.setSingleLine(true);
                box.setInputType(InputType.TYPE_CLASS_TEXT);
                box.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
                box.setText(value == null ? "" : value);
                box.setSelection(box.getText().length());
                box.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
                int pad = (int) (20 * a.getResources().getDisplayMetrics().density);
                FrameLayout wrap = new FrameLayout(a);
                wrap.setPadding(pad, pad / 2, pad, 0);
                wrap.addView(box);
                final boolean search = "q".equals(id);
                final AlertDialog d = new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                        .setTitle(title)
                        .setView(wrap)
                        .setPositiveButton(search ? "Search" : "Done", null)
                        .setNegativeButton("Cancel", null)
                        .create();
                final boolean[] sent = { false };
                final Runnable done = new Runnable() {
                    @Override public void run() {
                        if (sent[0]) return;
                        sent[0] = true;
                        toPage(id, box.getText().toString(), true);
                        d.dismiss();
                    }
                };
                box.addTextChangedListener(new TextWatcher() {
                    @Override public void beforeTextChanged(CharSequence s, int st, int c, int af) { }
                    @Override public void onTextChanged(CharSequence s, int st, int b, int c) { }
                    @Override public void afterTextChanged(Editable s) { if (!sent[0]) toPage(id, s.toString(), false); }
                });
                box.setOnEditorActionListener(new TextView.OnEditorActionListener() {
                    @Override public boolean onEditorAction(TextView v, int action, KeyEvent ev) {
                        if (action == EditorInfo.IME_ACTION_SEARCH || action == EditorInfo.IME_ACTION_DONE
                                || (ev != null && ev.getKeyCode() == KeyEvent.KEYCODE_ENTER && ev.getAction() == KeyEvent.ACTION_DOWN)) {
                            done.run();
                            return true;
                        }
                        return false;
                    }
                });
                d.setOnShowListener(new DialogInterface.OnShowListener() {
                    @Override public void onShow(DialogInterface di) {
                        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(new View.OnClickListener() {
                            @Override public void onClick(View v) { done.run(); }
                        });
                        box.requestFocus();
                        box.postDelayed(new Runnable() {
                            @Override public void run() {
                                InputMethodManager imm = (InputMethodManager) a.getSystemService(Context.INPUT_METHOD_SERVICE);
                                if (imm != null) imm.showSoftInput(box, InputMethodManager.SHOW_IMPLICIT);
                            }
                        }, 150);
                    }
                });
                Window w = d.getWindow();
                if (w != null) {
                    w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
                    w.setGravity(Gravity.TOP);
                }
                d.show();
            }
        });
        return "ok";
    }

    private void toPage(String id, String text, boolean done) {
        final String js = "window.LumenText&&LumenText(" + JSONObject.quote(id) + "," + JSONObject.quote(text) + "," + done + ")";
        web.evaluateJavascript(js, null);
    }

    // ------------------------------------------------------------------ on-screen keyboard (key entry)

    @JavascriptInterface
    public void showKeyboard() {
        main.post(new Runnable() {
            @Override public void run() {
                InputMethodManager imm = (InputMethodManager) act.getSystemService(Context.INPUT_METHOD_SERVICE);
                web.requestFocus();
                if (imm != null) imm.showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
            }
        });
    }

    @JavascriptInterface
    public void hideKeyboard() {
        main.post(new Runnable() {
            @Override public void run() {
                InputMethodManager imm = (InputMethodManager) act.getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) imm.hideSoftInputFromWindow(web.getWindowToken(), 0);
            }
        });
    }

    /** "default" if Lumen is the Home app, "on" if the Home-button service is enabled, else "off". */
    @JavascriptInterface
    public String homeOverride() {
        ResolveInfo home = pm.resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0);
        if (home != null && act.getPackageName().equals(home.activityInfo.packageName)) return "default";
        String enabled = Settings.Secure.getString(act.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        String me = new ComponentName(act, HomeWatcherService.class).flattenToString();
        String meShort = new ComponentName(act, HomeWatcherService.class).flattenToShortString();
        if (enabled != null) {
            for (String s : enabled.split(":")) {
                if (s.equalsIgnoreCase(me) || s.equalsIgnoreCase(meShort)) return "on";
            }
        }
        return "off";
    }

    // ------------------------------------------------------------------ icons / banners

    void clearImages() { images.clear(); }

    /** PNG of an app's TV banner (640x360, the 16:9 Android TV banner at 2x) or icon (192x192), or null. */
    byte[] image(String pkg, boolean banner) {
        if (pkg == null) return null;
        String key = (banner ? "b:" : "i:") + pkg;
        byte[] cached = images.get(key);
        if (cached != null) return cached;
        try {
            Drawable d = null;
            int w, h;
            if (banner) {
                Intent li = pm.getLeanbackLaunchIntentForPackage(pkg);
                if (li != null && li.getComponent() != null) {
                    ActivityInfo ai = pm.getActivityInfo(li.getComponent(), 0);
                    d = ai.loadBanner(pm);
                }
                if (d == null) d = pm.getApplicationBanner(pkg);
                w = 640; h = 360;
            } else {
                d = pm.getApplicationIcon(pkg);
                w = 192; h = 192;
            }
            if (d == null) return null;
            Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(bmp);
            d.setBounds(0, 0, w, h);
            d.draw(c);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
            bmp.recycle();
            byte[] png = out.toByteArray();
            images.put(key, png);
            return png;
        } catch (Exception e) {
            return null;
        }
    }

    // ------------------------------------------------------------------ status

    @JavascriptInterface
    public String network() {
        String type = "none";
        try {
            ConnectivityManager cm = (ConnectivityManager) act.getSystemService(Context.CONNECTIVITY_SERVICE);
            Network n = cm == null ? null : cm.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
            if (c != null) {
                if (c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) type = "ethernet";
                else if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) type = "wifi";
                else type = "other";
            }
        } catch (Exception ignored) { }
        return "{\"type\":\"" + type + "\"}";
    }

    /**
     * Game controllers: [{id, name, xbox, battery (0-100, -1 unknown), wired}], one per physical pad.
     * Only devices with analog sticks count, so the SHIELD remote and other key-only "gamepads" are left out.
     * Battery: InputDevice.getBatteryState() on Android 12+; on the SHIELD (Android 11) it is read from the
     * controller itself over Bluetooth LE (the standard Battery Service, which Xbox Series pads provide).
     * Unknown stays -1 so the page shows "?" rather than a wrong number.
     */
    @JavascriptInterface
    public String controllers() {
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        Map<String, Integer> nameUse = new java.util.HashMap<>();
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (!MainActivity.isGamepad(d)) continue;
            String name = d.getName() == null ? "Controller" : d.getName();
            String key = d.getDescriptor() != null ? d.getDescriptor() : name + d.getVendorId() + ":" + d.getProductId();
            if (!seen.add(key)) continue;
            boolean xbox = d.getVendorId() == MICROSOFT_VENDOR_ID || name.toLowerCase().contains("xbox");
            int battery = -1;
            boolean wired = false;
            if (Build.VERSION.SDK_INT >= 31) {
                BatteryState bs = d.getBatteryState();
                if (bs != null && bs.isPresent() && !Float.isNaN(bs.getCapacity())) battery = Math.round(bs.getCapacity() * 100f);
            }
            if (battery < 0) {
                // Same-named pads (two Xbox controllers) are matched to bonded Bluetooth devices in order.
                int nth = nameUse.containsKey(name) ? nameUse.get(name) : 0;
                nameUse.put(name, nth + 1);
                BluetoothDevice bt = bondedByName(name, nth);
                if (bt != null) battery = ble().level(bt);
                else if (xbox) wired = true; // no Bluetooth pairing with that name: plugged in by USB
            }
            try {
                JSONObject o = new JSONObject();
                o.put("id", id);
                o.put("name", name);
                o.put("xbox", xbox);
                o.put("battery", battery);
                o.put("wired", wired);
                out.put(o);
            } catch (Exception ignored) { }
        }
        return out.toString();
    }

    private BleBattery ble;
    private Runnable onControllersChanged;

    /** Called (on the main thread) when a controller reports a new battery level. */
    void setOnControllersChanged(Runnable r) { onControllersChanged = r; }

    private synchronized BleBattery ble() {
        if (ble == null) {
            ble = new BleBattery(act, new Runnable() {
                @Override public void run() { if (onControllersChanged != null) main.post(onControllersChanged); }
            });
        }
        return ble;
    }

    /** The nth bonded Bluetooth device whose name matches an input device's name, or null. */
    private BluetoothDevice bondedByName(String name, int nth) {
        try {
            if (Build.VERSION.SDK_INT >= 31
                    && act.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                return null;
            }
            BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
            if (a == null || !a.isEnabled()) return null;
            Set<BluetoothDevice> bonded = a.getBondedDevices();
            if (bonded == null) return null;
            java.util.List<BluetoothDevice> hits = new java.util.ArrayList<>();
            for (BluetoothDevice b : bonded) {
                String bn = b.getName();
                if (bn != null && bn.equalsIgnoreCase(name)) hits.add(b);
            }
            java.util.Collections.sort(hits, new java.util.Comparator<BluetoothDevice>() {
                @Override public int compare(BluetoothDevice x, BluetoothDevice y) { return x.getAddress().compareTo(y.getAddress()); }
            });
            return nth < hits.size() ? hits.get(nth) : null;
        } catch (SecurityException e) {
            return null;
        }
    }

    /** A controller (re)connected: read its battery again straight away. */
    void onBluetooth(Intent i) {
        if (!BluetoothDevice.ACTION_ACL_CONNECTED.equals(i.getAction()) && !BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(i.getAction())) return;
        BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
        if (d != null && ble != null) ble.forget(d.getAddress());
    }

    void close() {
        if (ble != null) ble.close();
        phoneStop();
    }
}
