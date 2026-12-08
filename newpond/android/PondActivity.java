package ru.crystalgames.fishing.newpond;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;

public final class PondActivity extends Activity {
    private WebView pond;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setSystemUiVisibility(5894);
        pond = new WebView(this);
        pond.setBackgroundColor(0xff172c2a);
        pond.getSettings().setJavaScriptEnabled(true);
        pond.getSettings().setDomStorageEnabled(true);
        pond.getSettings().setAllowContentAccess(false);
        pond.getSettings().setBlockNetworkLoads(true);
        setContentView(pond);
        pond.loadUrl("file:///android_asset/index.html");
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    @Override protected void onPause() {
        pond.evaluateJavascript("window.pondPause && window.pondPause()", null);
        pond.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (pond != null) pond.onResume();
    }
}
