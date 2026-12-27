package app.lumen.launcher;

import android.service.dreams.DreamService;
import android.webkit.WebView;

/**
 * Lumen as the SHIELD's screensaver: Settings › Device Preferences › Screen saver › Lumen.
 * Shows saver.html (Unsplash slideshow + live clock). Any button press wakes the SHIELD as usual.
 */
public class SaverDream extends DreamService {
    private WebView web;

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(false);
        setFullscreen(true);
        setScreenBright(true);
        web = new WebView(this);
        Web.setup(this, web, new Bridge(this, web), "saver.html", null);
        setContentView(web);
    }

    @Override
    public void onDetachedFromWindow() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDetachedFromWindow();
    }
}
