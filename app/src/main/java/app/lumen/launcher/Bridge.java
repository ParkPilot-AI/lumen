package app.lumen.launcher;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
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
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.lang.reflect.Method;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** window.LumenNative: everything the launcher and screensaver pages ask of Android. */
public class Bridge {

    /** Hidden-but-broadcast Android action carrying a Bluetooth device's battery level. */
    static final String ACTION_BATTERY_LEVEL_CHANGED = "android.bluetooth.device.action.BATTERY_LEVEL_CHANGED";
    private static final String EXTRA_BATTERY_LEVEL = "android.bluetooth.device.extra.BATTERY_LEVEL";
    private static final int MICROSOFT_VENDOR_ID = 0x045E;

    private final Context act;          // the launcher Activity, or the screensaver service
    private final WebView web;
    private final PackageManager pm;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, byte[]> images = new ConcurrentHashMap<>();
    private final Map<String, Integer> btBattery = new ConcurrentHashMap<>(); // by BT address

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
     * Game controllers: [{id, name, xbox, battery (0-100, -1 unknown), wired}].
     * Battery: InputDevice.getBatteryState() on Android 12+, else the Bluetooth battery level
     * (what the SHIELD shows in Settings › Remotes & Accessories).
     */
    @JavascriptInterface
    public String controllers() {
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (!MainActivity.isGamepad(d)) continue;
            String desc = d.getDescriptor();
            if (desc != null && !seen.add(desc)) continue;
            String name = d.getName() == null ? "Controller" : d.getName();
            boolean xbox = d.getVendorId() == MICROSOFT_VENDOR_ID || name.toLowerCase().contains("xbox");
            int battery = -1;
            boolean wired = false;
            if (Build.VERSION.SDK_INT >= 31) {
                BatteryState bs = d.getBatteryState();
                if (bs != null && bs.isPresent() && !Float.isNaN(bs.getCapacity())) {
                    battery = Math.round(bs.getCapacity() * 100f);
                }
            }
            if (battery < 0) {
                int bt = bluetoothBattery(name);
                if (bt >= 0) battery = bt;
                else if (bt == NOT_BLUETOOTH && xbox) wired = true; // Xbox pad on USB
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

    private static final int NOT_BLUETOOTH = -2;

    /** Battery % of the bonded, connected Bluetooth device with this name; -1 unknown; -2 no such device. */
    private int bluetoothBattery(String name) {
        try {
            if (Build.VERSION.SDK_INT >= 31
                    && act.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                return -1;
            }
            BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
            if (a == null || !a.isEnabled()) return NOT_BLUETOOTH;
            Set<BluetoothDevice> bonded = a.getBondedDevices();
            if (bonded == null) return NOT_BLUETOOTH;
            boolean found = false;
            for (BluetoothDevice b : bonded) {
                String bn = b.getName();
                if (bn == null || !(bn.equalsIgnoreCase(name) || name.toLowerCase().contains(bn.toLowerCase()))) continue;
                found = true;
                Integer fromBroadcast = btBattery.get(b.getAddress());
                int level = -1;
                try {
                    Method m = BluetoothDevice.class.getMethod("getBatteryLevel");
                    Object r = m.invoke(b);
                    if (r instanceof Integer) level = (Integer) r;
                } catch (Throwable ignored) { }
                if (level < 0 && fromBroadcast != null) level = fromBroadcast;
                if (level >= 0) return Math.min(100, level);
            }
            return found ? -1 : NOT_BLUETOOTH;
        } catch (SecurityException e) {
            return -1;
        }
    }

    void onBluetooth(Intent i) {
        if (!ACTION_BATTERY_LEVEL_CHANGED.equals(i.getAction())) return;
        BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
        int level = i.getIntExtra(EXTRA_BATTERY_LEVEL, -1);
        if (d != null && level >= 0) btBattery.put(d.getAddress(), level);
    }
}
