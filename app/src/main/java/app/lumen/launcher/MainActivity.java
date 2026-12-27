package app.lumen.launcher;

import android.app.Activity;
import android.bluetooth.BluetoothDevice;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.input.InputManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.speech.RecognizerIntent;
import android.webkit.WebView;
import org.json.JSONObject;
import java.util.ArrayList;

/**
 * Lumen home screen: a full-screen WebView (assets/web/index.html) driven by the SHIELD remote,
 * Xbox / SHIELD controllers or a keyboard. Holding OK (or pressing X / Menu) opens a tile's options.
 */
public class MainActivity extends Activity implements InputManager.InputDeviceListener {

    private WebView web;
    private Bridge bridge;
    private boolean pageReady;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private ConnectivityManager.NetworkCallback netCallback;

    // Select-key long press
    private boolean selectDown, selectLong;
    // Analog stick / hat → D-pad steps
    private String stickDir, hatDir;
    private int stickDevice = -1;
    private final Runnable stickRepeat = new Runnable() {
        @Override public void run() {
            if (stickDir != null) { sendInput(stickDir, stickDevice); ui.postDelayed(this, 150); }
        }
    };
    private final Runnable batteryPoll = new Runnable() {
        @Override public void run() { sendEvent("controllers"); ui.postDelayed(this, 60_000); }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        bridge = new Bridge(this, web);
        bridge.setOnControllersChanged(new Runnable() {
            @Override public void run() { sendEvent("controllers"); }
        });
        setContentView(web);
        Web.setup(this, web, bridge, "index.html", new Runnable() {
            @Override public void run() { pageReady = true; }
        });
        web.requestFocus();
        registerReceivers();
        immersive();
    }

    // ------------------------------------------------------------------ page <-> native

    void sendInput(String action, int deviceId) {
        if (!pageReady) return;
        web.evaluateJavascript("window.LumenInput&&LumenInput('" + action + "'," + deviceId + ")", null);
    }

    void sendEvent(final String name) {
        ui.post(new Runnable() {
            @Override public void run() {
                if (pageReady) web.evaluateJavascript("window.LumenEvent&&LumenEvent('" + name + "')", null);
            }
        });
    }

    // ------------------------------------------------------------------ input

    /** Key → action. Xbox: A select, B back, X options, Y all apps, Menu settings, View all apps, Guide home. */
    private static String action(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_UP: return "up";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "down";
            case KeyEvent.KEYCODE_DPAD_LEFT: return "left";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "right";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A: return "select";
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_BUTTON_B: return "back";
            case KeyEvent.KEYCODE_BUTTON_X:
            case KeyEvent.KEYCODE_MENU: return "options";
            case KeyEvent.KEYCODE_BUTTON_Y:
            case KeyEvent.KEYCODE_BUTTON_SELECT: return "apps";
            case KeyEvent.KEYCODE_BUTTON_START:
            case KeyEvent.KEYCODE_SETTINGS: return "menu";
            case KeyEvent.KEYCODE_BUTTON_MODE: return "home";
            default: return null;
        }
    }

    private static boolean isDirection(String a) {
        return "up".equals(a) || "down".equals(a) || "left".equals(a) || "right".equals(a);
    }

    /**
     * A real game controller: gamepad buttons AND analog sticks. The SHIELD remote and other key-only
     * devices also claim to be gamepads (sources 0x701) but have no joystick, so they're excluded.
     */
    static boolean isGamepad(InputDevice d) {
        if (d == null || d.isVirtual()) return false;
        int s = d.getSources();
        boolean buttons = (s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD;
        boolean sticks = (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
        String n = d.getName() == null ? "" : d.getName().toLowerCase();
        return buttons && sticks && !n.contains("remote");
    }

    private static int deviceId(InputDevice d) {
        return isGamepad(d) ? d.getId() : -1;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        String a = action(e.getKeyCode());
        if (a == null) return super.dispatchKeyEvent(e);
        int id = deviceId(e.getDevice());

        if ("select".equals(a)) {
            // Tap = select; hold ~0.55 s = options (the SHIELD remote has no spare button for it).
            if (e.getAction() == KeyEvent.ACTION_DOWN) {
                if (e.getRepeatCount() == 0) { selectDown = true; selectLong = false; }
                else if (selectDown && !selectLong && e.getEventTime() - e.getDownTime() >= 550) {
                    selectLong = true;
                    sendInput("hold", id);
                }
            } else if (e.getAction() == KeyEvent.ACTION_UP) {
                if (selectDown && !selectLong) sendInput("select", id);
                selectDown = false;
            }
            return true;
        }

        if (e.getAction() == KeyEvent.ACTION_DOWN && (e.getRepeatCount() == 0 || isDirection(a))) {
            sendInput(a, id);
        }
        return true; // a launcher never closes on Back
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if ((e.getSource() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK
                || e.getAction() != MotionEvent.ACTION_MOVE) {
            return super.dispatchGenericMotionEvent(e);
        }
        int id = deviceId(e.getDevice());
        String hat = dir(e.getAxisValue(MotionEvent.AXIS_HAT_X), e.getAxisValue(MotionEvent.AXIS_HAT_Y), 0.5f);
        if (hat != null && !hat.equals(hatDir)) sendInput(hat, id);
        hatDir = hat;

        String stick = dir(e.getAxisValue(MotionEvent.AXIS_X), e.getAxisValue(MotionEvent.AXIS_Y), 0.6f);
        if (stick == null) {
            stickDir = null;
            ui.removeCallbacks(stickRepeat);
        } else if (!stick.equals(stickDir)) {
            stickDir = stick;
            stickDevice = id;
            sendInput(stick, id);
            ui.removeCallbacks(stickRepeat);
            ui.postDelayed(stickRepeat, 400);
        }
        return true;
    }

    private static String dir(float x, float y, float t) {
        if (Math.abs(x) < t && Math.abs(y) < t) return null;
        if (Math.abs(x) > Math.abs(y)) return x > 0 ? "right" : "left";
        return y > 0 ? "down" : "up";
    }

    @Override public void onInputDeviceAdded(int id) { sendEvent("controllers"); }
    @Override public void onInputDeviceRemoved(int id) { sendEvent("controllers"); }
    @Override public void onInputDeviceChanged(int id) { sendEvent("controllers"); }

    // ------------------------------------------------------------------ system events

    private final BroadcastReceiver packages = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { bridge.clearImages(); sendEvent("apps"); }
    };
    private final BroadcastReceiver bluetooth = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { bridge.onBluetooth(i); sendEvent("controllers"); }
    };

    private void register(BroadcastReceiver r, IntentFilter f) {
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(r, f, Context.RECEIVER_EXPORTED);
        else registerReceiver(r, f);
    }

    private void registerReceivers() {
        IntentFilter pf = new IntentFilter();
        pf.addAction(Intent.ACTION_PACKAGE_ADDED);
        pf.addAction(Intent.ACTION_PACKAGE_REMOVED);
        pf.addAction(Intent.ACTION_PACKAGE_CHANGED);
        pf.addAction(Intent.ACTION_PACKAGE_REPLACED);
        pf.addDataScheme("package");
        register(packages, pf);

        IntentFilter bf = new IntentFilter();
        bf.addAction(BluetoothDevice.ACTION_ACL_CONNECTED);
        bf.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED);
        register(bluetooth, bf);

        InputManager im = (InputManager) getSystemService(Context.INPUT_SERVICE);
        if (im != null) im.registerInputDeviceListener(this, ui);

        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm != null) {
            netCallback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { sendEvent("network"); }
                @Override public void onLost(Network n) { sendEvent("network"); }
                @Override public void onCapabilitiesChanged(Network n, NetworkCapabilities c) { sendEvent("network"); }
            };
            try { cm.registerDefaultNetworkCallback(netCallback); } catch (Exception ignored) { netCallback = null; }
        }
    }

    // ------------------------------------------------------------------ lifecycle

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    protected void onResume() {
        super.onResume();
        immersive();
        web.onResume();
        sendEvent("resume");
        ui.removeCallbacks(batteryPoll);
        ui.postDelayed(batteryPoll, 60_000);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause(); // stops CSS animations while another app is in front
        ui.removeCallbacks(batteryPoll);
        stickDir = null;
        ui.removeCallbacks(stickRepeat);
        selectDown = false;
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != Bridge.VOICE_REQUEST) return;
        String text = "";
        if (result == RESULT_OK && data != null) {
            ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty() && r.get(0) != null) text = r.get(0);
        }
        final String js = "window.LumenVoice&&LumenVoice(" + JSONObject.quote(text) + ")";
        ui.postDelayed(new Runnable() { @Override public void run() { web.evaluateJavascript(js, null); } }, 250);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        sendEvent("home");
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(packages); } catch (Exception ignored) { }
        try { unregisterReceiver(bluetooth); } catch (Exception ignored) { }
        InputManager im = (InputManager) getSystemService(Context.INPUT_SERVICE);
        if (im != null) im.unregisterInputDeviceListener(this);
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm != null && netCallback != null) {
            try { cm.unregisterNetworkCallback(netCallback); } catch (Exception ignored) { }
        }
        ui.removeCallbacksAndMessages(null);
        bridge.close();
        web.destroy();
        super.onDestroy();
    }
}
