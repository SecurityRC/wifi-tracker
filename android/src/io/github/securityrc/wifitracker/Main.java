package io.github.securityrc.wifitracker;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.*;
import android.net.wifi.*;
import android.os.*;
import android.provider.*;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import org.json.*;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Shows the Wi-Fi tracker website and hands it the radio readings that a web page cannot get by itself. */
public class Main extends Activity {
  static final String HOST = "securityrc.github.io", PATH = "/wifi-tracker/", HOME = "https://" + HOST + PATH;
  WebView web; ValueCallback<Uri[]> picking; WifiManager wm; ConnectivityManager cm;

  static boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE); cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this); setContentView(web);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.addJavascriptInterface(new Radio(), "WTRadio");
    web.setWebViewClient(new WebViewClient() {
      // only our own pages open in here, so nothing else can ask for the radio readings
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (ours(r.getUrl())) return false;
        String k = r.getUrl().getScheme(); if ("https".equals(k) || "http".equals(k)) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) {}
        return true; }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='font:20px sans-serif;padding:32px'><h2>No connection</h2><p>The first time, this app needs the internet to load. Connect, then try again.</p><p><a href='" + HOME + "'>Try again</a></p>", "text/html", "utf-8", null); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null); picking = cb;
        try { Intent i = p.createIntent(); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE); startActivityForResult(i, 2); } catch (ActivityNotFoundException e) { picking = null; return false; } return true; }
      @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i("WT", m.message()); return true; }
    });
    if (b == null || web.restoreState(b) == null) web.loadUrl(HOME);
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
  @Override protected void onActivityResult(int q, int r, Intent d) { if (q == 2 && picking != null) {
    Uri[] u = WebChromeClient.FileChooserParams.parseResult(r, d); ClipData c = r == RESULT_OK && d != null ? d.getClipData() : null;
    if (c != null && c.getItemCount() > 0) { u = new Uri[c.getItemCount()]; for (int i = 0; i < u.length; i++) u[i] = c.getItemAt(i).getUri(); }
    picking.onReceiveValue(u); picking = null; } }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
  @Override public void onBackPressed() {
    web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return 1}const b=document.getElementById('back');if(b&&!b.hidden&&b.offsetParent){b.click();return 1}return 0})()", v -> { if (!"1".equals(v)) moveTaskToBack(true); }); }

  boolean allowed() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }

  class Radio {
    /** what: allow = ask for location permission, location = location switch, app = this app's settings, wifi = Wi-Fi settings */
    @JavascriptInterface public void fix(String what) { runOnUiThread(() -> { try {
      if (what.equals("allow")) requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
      else if (what.equals("location")) startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
      else if (what.equals("wifi")) startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
      else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
    } catch (ActivityNotFoundException e) {} }); }
    @JavascriptInterface public boolean scan() { try { return allowed() && wm.startScan(); } catch (RuntimeException e) { return false; } }
    @JavascriptInterface public void copy(String t) { runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Wi-Fi report", t))); }
    @JavascriptInterface public boolean save(String name, String type, String text) {
      ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.DISPLAY_NAME, name); v.put(MediaStore.Downloads.MIME_TYPE, type);
      try { Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) return false;
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
        runOnUiThread(() -> Toast.makeText(Main.this, "Saved in Downloads", Toast.LENGTH_LONG).show()); return true;
      } catch (Exception e) { return false; } }

    @JavascriptInterface public String state() { JSONObject o = new JSONObject(); try {
      o.put("v", 2); o.put("perm", allowed()); o.put("ask", shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_FINE_LOCATION));
      o.put("loc", ((LocationManager) getSystemService(LOCATION_SERVICE)).isLocationEnabled()); o.put("on", wm.isWifiEnabled());
      Network n = cm.getActiveNetwork(); NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
      o.put("net", c == null ? "none" : c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "cell" : c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "wifi" : "other");
      if (!allowed()) return o.toString();
      WifiInfo i = wm.getConnectionInfo(); boolean joined = i != null && i.getNetworkId() != -1 && i.getRssi() > -127; o.put("joined", joined);
      String me = joined ? i.getBSSID() : null; int f = joined ? i.getFrequency() : 0;
      if (joined) { o.put("dbm", i.getRssi()); o.put("mhz", f); o.put("link", i.getLinkSpeed()); String s = i.getSSID(); if (s != null && !s.equals(WifiManager.UNKNOWN_SSID)) o.put("ssid", s.replaceAll("^\"|\"$", "")); if (me != null && me.length() == 17) o.put("ap", me.substring(9)); }
      scanned(o, me, f);
    } catch (JSONException | RuntimeException e) { Log.w("WT", e); } return o.toString(); }

    void scanned(JSONObject o, String me, int f) throws JSONException {
      List<ScanResult> L = wm.getScanResults(); long now = SystemClock.elapsedRealtime(), age = Long.MAX_VALUE; ScanResult mine = null;
      List<ScanResult> fresh = new ArrayList<>(); for (ScanResult r : L) { long a = now - r.timestamp / 1000; age = Math.min(age, a); if (a > 45000) continue; fresh.add(r); if (r.BSSID != null && r.BSSID.equalsIgnoreCase(me)) mine = r; }
      if (fresh.isEmpty()) return; o.put("age", age);
      int lo = f - 10, hi = f + 10; if (mine != null) { int[] w = span(mine); lo = w[0]; hi = w[1]; o.put("wide", hi - lo); load(o, mine); }
      // one access point often sends several network names from nearly the same address, so count it once
      Map<String, Integer> near = new HashMap<>(), over = new HashMap<>(); String own = me == null ? "" : radio(me, f);
      for (ScanResult r : fresh) { if (r.BSSID == null || r.level < -88) continue; String k = radio(r.BSSID, r.frequency); near.merge(k, r.level, Math::max);
        int[] w = span(r); if (f > 0 && !k.equals(own) && w[0] < hi && w[1] > lo && r.level >= -82) over.merge(k, r.level, Math::max); }
      o.put("near", near.size()); if (!near.isEmpty()) o.put("best", Collections.max(near.values()));
      if (f > 0) { o.put("over", over.size()); if (!over.isEmpty()) o.put("top", Collections.max(over.values())); }
    }
    String radio(String b, int f) { return b.toLowerCase(Locale.ROOT).substring(3, 16) + f; }
    int[] span(ScanResult r) { int w = r.channelWidth == ScanResult.CHANNEL_WIDTH_40MHZ ? 40 : r.channelWidth == ScanResult.CHANNEL_WIDTH_80MHZ || r.channelWidth == ScanResult.CHANNEL_WIDTH_80MHZ_PLUS_MHZ ? 80 : r.channelWidth == ScanResult.CHANNEL_WIDTH_160MHZ ? 160 : r.channelWidth == 5 ? 320 : 20;
      int m = w == 20 ? r.frequency : w == 160 && r.centerFreq1 > 0 ? r.centerFreq1 : r.centerFreq0 > 0 ? r.centerFreq0 : r.frequency; return new int[]{m - w / 2, m + w / 2}; }
    /** Many access points announce how many devices they have and how busy their channel is (element 11). */
    void load(JSONObject o, ScanResult r) throws JSONException { if (Build.VERSION.SDK_INT < 30) return;
      for (ScanResult.InformationElement e : r.getInformationElements()) if (e.getId() == 11) { ByteBuffer b = e.getBytes(); if (b.remaining() < 3) return; int a = b.get() & 255, z = b.get() & 255; o.put("users", a + z * 256); o.put("busy", Math.round((b.get() & 255) / 2.55)); return; } }
  }
}
