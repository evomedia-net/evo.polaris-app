package net.evomedia.polaris;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

/**
 * THE APP'S WINDOW KEEPS CLEAR OF THE PHONE'S BARS, AND IN FULL SCREEN OF NOTHING (#15).
 *
 * Capacitor's own handling (SystemBars, insetsHandling "css") pads the window
 * by the system bars and the display cutout together. Full screen hides the
 * bars (native-shim.js), but a camera hole's inset does not go away with them,
 * so the window kept a top padding the height of the cutout: a black strip
 * across the top of the sky, on most current Android phones.
 *
 * So the padding is done here instead (capacitor.config.json turns
 * Capacitor's off):
 *
 *   - bars showing: padded by the bars and the cutout, exactly as before, and
 *     the page needs to know nothing;
 *   - bars hidden (full screen): no padding at all, so the sky runs under the
 *     camera hole to every edge, and the cutout's inset is handed to the page
 *     as --app-inset-top/right/bottom/left. native-shim.js folds those into
 *     polaris's own env(safe-area-inset-*) rules, which already keep the
 *     full-screen controls clear of a notch in a browser.
 *
 * The keyboard's inset still lifts the bottom, as Capacitor's did.
 */
public class MainActivity extends BridgeActivity {

    private String lastInsets = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Allow drawing under the cutout on every side it can be on. From
        // Android 15 an edge-to-edge app gets this anyway; before that the
        // default would keep the window out of the cutout in full screen.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            getWindow().setAttributes(lp);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            boolean full = !insets.isVisible(WindowInsetsCompat.Type.statusBars())
                && !insets.isVisible(WindowInsetsCompat.Type.navigationBars());

            Insets pad = full ? Insets.NONE : Insets.max(bars, cutout);
            v.setPadding(pad.left, pad.top, pad.right, keyboard ? ime.bottom : pad.bottom);
            publish(full ? cutout : Insets.NONE);

            // Returning CONSUMED stops later recalculation (Capacitor's note,
            // https://issues.chromium.org/issues/461332423), so hand on zeros.
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                .build();
        });
    }

    /** Tell the page what it must keep its controls clear of, in CSS pixels. */
    private void publish(Insets in) {
        float d = getResources().getDisplayMetrics().density;
        String js = String.format(
            Locale.US,
            "window.__polarisAppInsets={top:%d,right:%d,bottom:%d,left:%d};"
                + "if(window.__polarisApplyInsets)window.__polarisApplyInsets();",
            Math.round(in.top / d), Math.round(in.right / d), Math.round(in.bottom / d), Math.round(in.left / d));
        if (js.equals(lastInsets)) return;
        lastInsets = js;
        WebView web = bridge != null ? bridge.getWebView() : null;
        if (web != null) web.post(() -> web.evaluateJavascript(js, null));
    }
}
