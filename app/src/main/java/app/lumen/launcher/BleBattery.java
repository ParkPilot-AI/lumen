package app.lumen.launcher;

import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.os.SystemClock;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Controller battery on Android 11 (SHIELD), where apps get no battery level for game controllers.
 * Reads the standard Bluetooth LE Battery Service (0x180F, level 0x2A19) from the controller itself, over
 * the link the system already has open for it, and subscribes to updates. Xbox Series controllers (and most
 * BLE pads) provide it. Opening our own GATT client doesn't affect the controller's input connection.
 */
final class BleBattery {
    private static final UUID BATTERY_SERVICE = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb");
    private static final UUID BATTERY_LEVEL = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb");
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final long RETRY_MS = 60_000;

    private final Context ctx;
    private final Runnable onChange;
    private final Map<String, Integer> levels = new ConcurrentHashMap<>();
    private final Map<String, BluetoothGatt> gatts = new ConcurrentHashMap<>();
    private final Map<String, Long> lastTry = new ConcurrentHashMap<>();
    private volatile boolean closed;

    BleBattery(Context ctx, Runnable onChange) {
        this.ctx = ctx.getApplicationContext();
        this.onChange = onChange;
    }

    /** Last known level (0-100) for this controller, or -1. Starts a read in the background if needed. */
    int level(BluetoothDevice d) {
        String a = d.getAddress();
        if (!closed && !gatts.containsKey(a)) {
            Long t = lastTry.get(a);
            long now = SystemClock.uptimeMillis();
            if (t == null || now - t > RETRY_MS) {
                lastTry.put(a, now);
                connect(d);
            }
        }
        Integer v = levels.get(a);
        return v == null ? -1 : v;
    }

    /** The controller reconnected or went away: drop the old connection so the next look reads afresh. */
    void forget(String address) {
        lastTry.remove(address);
        BluetoothGatt g = gatts.remove(address);
        if (g != null) {
            try { g.close(); } catch (Exception ignored) { }
        }
    }

    void close() {
        closed = true;
        for (BluetoothGatt g : gatts.values()) {
            try { g.disconnect(); g.close(); } catch (Exception ignored) { }
        }
        gatts.clear();
    }

    private void connect(BluetoothDevice d) {
        try {
            BluetoothGatt g = d.connectGatt(ctx, false, callback, BluetoothDevice.TRANSPORT_LE);
            if (g != null) gatts.put(d.getAddress(), g);
        } catch (SecurityException | IllegalArgumentException ignored) { }
    }

    private void store(BluetoothGatt g, BluetoothGattCharacteristic c) {
        Integer v = c.getIntValue(BluetoothGattCharacteristic.FORMAT_UINT8, 0);
        if (v == null) return;
        Integer old = levels.put(g.getDevice().getAddress(), Math.max(0, Math.min(100, v)));
        if (old == null || !old.equals(v)) onChange.run();
    }

    private final BluetoothGattCallback callback = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            try {
                if (state == BluetoothProfile.STATE_CONNECTED) {
                    g.discoverServices();
                } else if (state == BluetoothProfile.STATE_DISCONNECTED) {
                    gatts.remove(g.getDevice().getAddress());
                    g.close();
                }
            } catch (SecurityException ignored) { }
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            try {
                BluetoothGattService s = g.getService(BATTERY_SERVICE);
                BluetoothGattCharacteristic c = s == null ? null : s.getCharacteristic(BATTERY_LEVEL);
                if (c == null) { g.disconnect(); return; } // no Battery Service: stays "?"
                g.readCharacteristic(c);
            } catch (SecurityException ignored) { }
        }

        @Override
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            if (status != BluetoothGatt.GATT_SUCCESS || !BATTERY_LEVEL.equals(c.getUuid())) return;
            store(g, c);
            // Then ask to be told about changes (one GATT operation at a time, so only after the read).
            try {
                g.setCharacteristicNotification(c, true);
                BluetoothGattDescriptor d = c.getDescriptor(CCCD);
                if (d != null) {
                    d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                    g.writeDescriptor(d);
                }
            } catch (SecurityException ignored) { }
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            if (BATTERY_LEVEL.equals(c.getUuid())) store(g, c);
        }
    };
}
