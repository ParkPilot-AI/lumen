package app.lumen.launcher;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * "Lumen Home button": the SHIELD won't let you pick a different Home app, so when the stock
 * Android TV / Google TV home screen comes to the front (Home pressed, boot, an app closed)
 * this brings Lumen up instead. Enable it in Settings › Device Preferences › Accessibility.
 * It only listens to the stock launcher packages and reads no screen content.
 */
public class HomeWatcherService extends AccessibilityService {

    static final Set<String> STOCK_LAUNCHERS = new HashSet<>(Arrays.asList(
            "com.google.android.tvlauncher",
            "com.google.android.apps.tv.launcherx",
            "com.google.android.leanbacklauncher"));

    private long last;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence pkg = e.getPackageName();
        if (pkg == null || !STOCK_LAUNCHERS.contains(pkg.toString())) return;
        long now = SystemClock.uptimeMillis();
        if (now - last < 700) return;
        last = now;
        Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try { startActivity(i); } catch (Exception ignored) { }
    }

    @Override
    public void onInterrupt() { }
}
