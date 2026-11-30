package com.neonrush.game;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
public class MainActivity extends Activity {
  @Override public void onCreate(Bundle b){super.onCreate(b);
    getWindow().getDecorView().setSystemUiVisibility(5894|1024|512|4096);
    WebView w=new WebView(this); w.setBackgroundColor(0xff050611);
    WebSettings s=w.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setDefaultTextEncodingName("UTF-8"); w.setWebViewClient(new WebViewClient());
    setContentView(w); w.loadUrl("file:///android_asset/index.html");
  }
  @Override public void onBackPressed(){ super.onBackPressed(); }
}
