package uz.checkout.overlay;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;
import android.widget.Toast;

public final class CaptureActivity extends Activity {
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved == null) {
            startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(), 1);
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 1 && result == RESULT_OK && data != null) {
            startForegroundService(new Intent(this, OverlayService.class)
                .setAction(OverlayService.CAPTURE).putExtra("projection", data));
        } else {
            Toast.makeText(this, "Skan bekor qilindi", Toast.LENGTH_SHORT).show();
        }
        finish();
    }
}
