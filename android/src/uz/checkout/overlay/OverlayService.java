package uz.checkout.overlay;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.ByteBuffer;

public final class OverlayService extends Service {
    static final String CAPTURE = "uz.checkout.overlay.CAPTURE";
    private static final String STOP = "uz.checkout.overlay.STOP";
    private static final String ORIGIN = "https://checkout.invalid";
    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private LinearLayout edge, sheet;
    private WebView web;
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private boolean capturing;
    private volatile byte[] frame;
    private int density;
    private final Runnable timeout = () -> fail("Ekran tasviri kelmadi. Skanerlashni qayta boshlang.");

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        windows = getSystemService(WindowManager.class);
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("checkout", "CHECK-OUT yon tugmasi", NotificationManager.IMPORTANCE_LOW));
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction()) || !Settings.canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        boolean scan = CAPTURE.equals(intent.getAction());
        foreground(scan || capturing);
        if (scan) {
            Intent grant = intent.getParcelableExtra("projection");
            if (grant != null && !capturing) begin(grant);
        } else if (edge == null) showEdge(false);
        return START_NOT_STICKY;
    }

    private void foreground(boolean scan) {
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, OverlayService.class)
            .setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, "checkout")
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("CHECK-OUT")
            .setContentText(scan ? "Bir martalik ekran tasviri olinmoqda" : "Yon tugma yoqilgan")
            .setOngoing(true).addAction(new Notification.Action.Builder(null, "O‘chirish", stop).build()).build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(10, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE |
                (scan ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0));
        } else if (Build.VERSION.SDK_INT >= 29) {
            startForeground(10, notification, scan ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0);
        } else startForeground(10, notification);
    }

    private int dp(int px) { return Math.round(px * getResources().getDisplayMetrics().density); }

    private WindowManager.LayoutParams params(int width, int height, boolean keyboard) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(width, height,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            keyboard ? WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL : WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.RIGHT | Gravity.CENTER_VERTICAL;
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        return p;
    }

    private GradientDrawable surface(int color, int border) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(20));
        shape.setStroke(dp(1), border);
        return shape;
    }

    private boolean red() { return getSharedPreferences("appearance", MODE_PRIVATE).getBoolean("red", false); }
    private int accent() { return red() ? 0xfff33762 : 0xff457dff; }

    private Button button(String text, String description) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(Color.WHITE);
        b.setContentDescription(description);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setPadding(0, 0, 0, 0);
        b.setBackground(surface(red() ? 0xee381025 : 0xee14284e, accent()));
        return b;
    }

    private void showEdge(boolean expanded) {
        if (!Settings.canDrawOverlays(this) || capturing) return;
        removeEdge();
        edge = new LinearLayout(this);
        edge.setGravity(Gravity.CENTER_VERTICAL);
        if (expanded) {
            LinearLayout menu = new LinearLayout(this);
            menu.setOrientation(LinearLayout.VERTICAL);
            menu.setPadding(dp(4), dp(4), dp(4), dp(4));
            menu.setBackground(surface(0xee0c152a, accent()));
            Button scan = button("⌗", "Ekranni skanerlash");
            scan.setOnClickListener(v -> {
                showEdge(false);
                startActivity(new Intent(this, CaptureActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            });
            Button input = button("↗", "Matn yoki havola kiritish");
            input.setOnClickListener(v -> openSheet(null));
            menu.addView(scan, new LinearLayout.LayoutParams(dp(48), dp(48)));
            menu.addView(input, new LinearLayout.LayoutParams(dp(48), dp(48)));
            edge.addView(menu);
        }
        FrameLayout tap = new FrameLayout(this);
        tap.setContentDescription("CHECK-OUT tezkor menyusi");
        tap.setFocusable(true);
        tap.setOnClickListener(v -> showEdge(!expanded));
        View pill = new View(this);
        pill.setBackground(surface(accent(), 0xffdce7ff));
        FrameLayout.LayoutParams pillParams = new FrameLayout.LayoutParams(dp(10), dp(64), Gravity.RIGHT | Gravity.CENTER_VERTICAL);
        tap.addView(pill, pillParams);
        edge.addView(tap, new LinearLayout.LayoutParams(dp(44), dp(76)));
        try { windows.addView(edge, params(-2, -2, false)); }
        catch (WindowManager.BadTokenException | SecurityException denied) { edge = null; stopSelf(); }
    }

    private void removeEdge() {
        if (edge != null) {
            windows.removeView(edge);
            edge = null;
        }
    }

    private void begin(Intent grant) {
        closeSheet(false);
        removeEdge();
        capturing = true;
        try {
            projection = getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK, grant);
            projection.registerCallback(new MediaProjection.Callback() {
                @Override public void onStop() {
                    if (capturing) fail("Ekranni ulashish to‘xtatildi.");
                }
                @Override public void onCapturedContentResize(int width, int height) {
                    if (capturing && display != null && width > 0 && height > 0) {
                        try { configureReader(width, height); }
                        catch (RuntimeException error) { fail("Tasvir o‘lchami o‘zgardi. Qayta skanerlang."); }
                    }
                }
            }, main);
            DisplayMetrics metrics = new DisplayMetrics();
            windows.getDefaultDisplay().getRealMetrics(metrics);
            density = metrics.densityDpi;
            main.postDelayed(() -> {
                if (!capturing) return;
                try { configureReader(metrics.widthPixels, metrics.heightPixels); }
                catch (RuntimeException error) { fail("Ekran tasvirini olib bo‘lmadi."); }
            }, 600);
            main.postDelayed(timeout, 7000);
        } catch (RuntimeException error) {
            fail("Ekran tasvirini olib bo‘lmadi. Skanerlashni qayta boshlang.");
        }
    }

    private void configureReader(int width, int height) {
        float ratio = Math.min(1f, 2048f / Math.max(width, height));
        int w = Math.max(1, Math.round(width * ratio));
        int h = Math.max(1, Math.round(height * ratio));
        if (reader != null && reader.getWidth() == w && reader.getHeight() == h) return;
        ImageReader oldReader = reader;
        ImageReader next = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
        reader = next;
        next.setOnImageAvailableListener(source -> {
            try (Image image = source.acquireLatestImage()) {
                if (image == null || !capturing || source != reader) return;
                Image.Plane plane = image.getPlanes()[0];
                Bitmap padded = Bitmap.createBitmap(plane.getRowStride() / plane.getPixelStride(), h, Bitmap.Config.ARGB_8888);
                ByteBuffer pixels = plane.getBuffer();
                int size = padded.getByteCount();
                if (pixels.remaining() < size) {
                    ByteBuffer aligned = ByteBuffer.allocate(size);
                    aligned.put(pixels);
                    aligned.rewind();
                    pixels = aligned;
                }
                padded.copyPixelsFromBuffer(pixels);
                Bitmap bitmap = Bitmap.createBitmap(padded, 0, 0, w, h);
                try {
                    boolean visible = false;
                    for (int y = 0; y < h && !visible; y += Math.max(1, h / 22)) {
                        for (int x = 0; x < w; x += Math.max(1, w / 16)) {
                            if ((bitmap.getPixel(x, y) & 0x00ffffff) != 0) { visible = true; break; }
                        }
                    }
                    if (!visible) return;
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 93, bytes);
                    endCapture();
                    openSheet(bytes.toByteArray());
                } finally {
                    if (bitmap != padded) bitmap.recycle();
                    padded.recycle();
                }
            } catch (IllegalStateException error) {
                if (capturing && source == reader) fail("Tasvirni o‘qib bo‘lmadi.");
            }
        }, main);
        if (display == null) {
            display = projection.createVirtualDisplay("CHECK-OUT", w, h, density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, next.getSurface(), null, main);
        } else {
            display.resize(w, h, density);
            display.setSurface(next.getSurface());
        }
        if (oldReader != null) oldReader.close();
    }

    private void endCapture() {
        capturing = false;
        main.removeCallbacks(timeout);
        if (display != null) { display.release(); display = null; }
        ImageReader used = reader;
        reader = null;
        if (used != null) main.post(used::close);
        if (projection != null) { projection.stop(); projection = null; }
    }

    private void fail(String message) {
        endCapture();
        foreground(false);
        showEdge(false);
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private void openSheet(byte[] screenshot) {
        closeSheet(false);
        removeEdge();
        foreground(false);
        frame = screenshot;
        sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackground(surface(0xfa10172b, accent()));
        LinearLayout header = new LinearLayout(this);
        for (boolean useRed : new boolean[]{false, true}) {
            String label = useRed ? "Premium Red" : "Deep Blue";
            Button choice = button(label, label);
            choice.setOnClickListener(v -> {
                getSharedPreferences("appearance", MODE_PRIVATE).edit().putBoolean("red", useRed).apply();
                web.evaluateJavascript("document.documentElement.dataset.accent=" + (useRed ? "'red'" : "'blue'"), null);
                sheet.setBackground(surface(0xfa10172b, accent()));
            });
            header.addView(choice, new LinearLayout.LayoutParams(0, dp(45), 1));
        }
        Button close = button("×", "Panelni yopish");
        close.setOnClickListener(v -> closeSheet(true));
        header.addView(close, new LinearLayout.LayoutParams(dp(48), dp(45)));
        sheet.addView(header);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!"https".equals(request.getUrl().getScheme()) || !"checkout.invalid".equals(request.getUrl().getHost())) return missing();
                String path = request.getUrl().getPath();
                if ("/screen.jpg".equals(path)) {
                    byte[] data = frame;
                    frame = null;
                    return data == null ? missing() : new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(data));
                }
                if (path == null || path.contains("..") || !(path.startsWith("/packages/") || path.startsWith("/vendor/") ||
                    path.matches("/panel\\.(html|css|js)"))) return missing();
                String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" :
                    path.endsWith(".html") ? "text/html" : "application/octet-stream";
                try { return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, getAssets().open(path.substring(1))); }
                catch (IOException error) { return missing(); }
            }
        });
        sheet.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        resizeSheet();
        try { windows.addView(sheet, sheet.getLayoutParams()); }
        catch (WindowManager.BadTokenException | SecurityException denied) { closeSheet(false); stopSelf(); return; }
        web.loadUrl(ORIGIN + "/panel.html#" + (red() ? "red" : "blue") + (screenshot == null ? "" : "-scan"));
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found",
            java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void resizeSheet() {
        DisplayMetrics metrics = new DisplayMetrics();
        windows.getDefaultDisplay().getRealMetrics(metrics);
        sheet.setLayoutParams(params(Math.min(dp(420), metrics.widthPixels - dp(12)), (int)(metrics.heightPixels * .82), true));
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        if (sheet != null) {
            resizeSheet();
            windows.updateViewLayout(sheet, sheet.getLayoutParams());
        }
    }

    private void closeSheet(boolean resume) {
        frame = null;
        if (sheet != null) {
            if (sheet.isAttachedToWindow()) windows.removeView(sheet);
            sheet.removeView(web);
            web.destroy();
            sheet = null;
            web = null;
        }
        if (resume) showEdge(false);
    }

    @Override public void onDestroy() {
        endCapture();
        closeSheet(false);
        removeEdge();
        super.onDestroy();
    }
}
