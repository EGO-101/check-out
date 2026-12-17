package uz.checkout.overlay;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(36, 24, 36, 24);
        content.setBackgroundColor(Color.rgb(9, 17, 38));
        TextView title = new TextView(this);
        title.setText("CHECK-OUT");
        title.setTextSize(32);
        title.setTextColor(Color.WHITE);
        content.addView(title);
        TextView guide = new TextView(this);
        guide.setText("Yon tugmani yoqing va Telegram’ni oching. Skan faqat siz tasdiqlagan ekran tasvirini o‘qiydi.");
        guide.setTextColor(Color.WHITE);
        guide.setPadding(0, 24, 0, 24);
        content.addView(guide);
        Button start = new Button(this);
        start.setText("Yon tugmani yoqish");
        start.setOnClickListener(view -> {
            if (!Settings.canDrawOverlays(this)) {
                startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
                guide.setText("CHECK-OUT uchun boshqa ilovalar ustida ko‘rsatishni yoqing. Qaytgach tugmani yana bosing.");
                return;
            }
            startForegroundService(new Intent(this, OverlayService.class));
            moveTaskToBack(true);
        });
        content.addView(start);
        Button stop = new Button(this);
        stop.setText("Yon tugmani o‘chirish");
        stop.setOnClickListener(view -> stopService(new Intent(this, OverlayService.class)));
        content.addView(stop);
        setContentView(content);
    }
}
