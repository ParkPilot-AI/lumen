package app.lumen.launcher;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.Locale;

/**
 * "Set up from your phone": a tiny web page on the local network (http://&lt;shield-ip&gt;:8642) for typing
 * what's painful on a TV remote: the ONYX sync code, provider username, profile and the Unsplash key.
 * Runs only while Lumen's setup screen is open, and only accepts a save carrying the 4-digit code shown
 * on the TV.
 */
final class PhoneServer {
    interface Listener { void onSave(JSONObject values); }

    private static final int PORT = 8642;
    private final Listener listener;
    private final String page;
    private ServerSocket server;
    private volatile boolean running;
    final String pin;
    String url;

    PhoneServer(String pageHtml, Listener listener) {
        this.page = pageHtml;
        this.listener = listener;
        this.pin = String.format(Locale.ROOT, "%04d", new SecureRandom().nextInt(10000));
    }

    /** Starts listening; returns the address to show on the TV, or null without a network. */
    String start() throws java.io.IOException {
        String ip = localIp();
        if (ip == null) return null;
        try { server = new ServerSocket(PORT); } catch (java.io.IOException e) { server = new ServerSocket(0); }
        running = true;
        url = "http://" + ip + ":" + server.getLocalPort() + "/";
        Thread t = new Thread(new Runnable() {
            @Override public void run() { loop(); }
        }, "phone-setup");
        t.setDaemon(true);
        t.start();
        return url;
    }

    void stop() {
        running = false;
        try { if (server != null) server.close(); } catch (Exception ignored) { }
    }

    private void loop() {
        while (running) {
            try (Socket s = server.accept()) {
                s.setSoTimeout(8000);
                handle(s);
            } catch (Exception e) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket s) throws Exception {
        InputStream in = new BufferedInputStream(s.getInputStream());
        String requestLine = line(in);
        if (requestLine == null) return;
        int length = 0;
        String h;
        while ((h = line(in)) != null && !h.isEmpty()) {
            if (h.toLowerCase(Locale.ROOT).startsWith("content-length:")) {
                try { length = Integer.parseInt(h.substring(15).trim()); } catch (NumberFormatException ignored) { }
            }
        }
        String[] parts = requestLine.split(" ");
        String method = parts.length > 0 ? parts[0] : "";
        String path = parts.length > 1 ? parts[1] : "/";
        OutputStream out = s.getOutputStream();

        if ("GET".equals(method) && (path.equals("/") || path.startsWith("/?"))) {
            send(out, 200, "text/html; charset=utf-8", page);
        } else if ("POST".equals(method) && path.equals("/save") && length > 0 && length < 20000) {
            byte[] body = new byte[length];
            int read = 0;
            while (read < length) {
                int n = in.read(body, read, length - read);
                if (n < 0) break;
                read += n;
            }
            JSONObject v;
            try { v = new JSONObject(new String(body, 0, read, StandardCharsets.UTF_8)); } catch (Exception e) { v = null; }
            if (v == null || !pin.equals(v.optString("pin"))) {
                send(out, 403, "application/json", "{\"ok\":false,\"error\":\"pin\"}");
                return;
            }
            v.remove("pin");
            listener.onSave(v);
            send(out, 200, "application/json", "{\"ok\":true}");
        } else {
            send(out, 404, "text/plain", "Not found");
        }
    }

    private static String line(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 8192) return null;
        }
        if (c == -1 && b.size() == 0) return null;
        return b.toString("UTF-8");
    }

    private static void send(OutputStream out, int code, String type, String body) throws java.io.IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        String status = code == 200 ? "OK" : code == 403 ? "Forbidden" : "Not Found";
        String head = "HTTP/1.1 " + code + " " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + b.length
                + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.UTF_8));
        out.write(b);
        out.flush();
    }

    /** The TV's address on the home network (Ethernet or Wi-Fi), IPv4. */
    static String localIp() {
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception ignored) { }
        return null;
    }
}
