package dev.nexus.agent;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class CameraActivity extends ComponentActivity {
    public static final String EXTRA_IMAGE_PATH = "nexus_image_path";
    private static final int CAMERA_PERMISSION_REQUEST = 4101;

    private PreviewView previewView;
    private TextView statusView;
    private Button permissionButton;
    private Button switchCameraButton;
    private Button flashButton;
    private Button captureButton;
    private ImageCapture imageCapture;
    private Camera camera;
    private CameraSelector cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA;
    private ProcessCameraProvider cameraProvider;
    private ExecutorService cameraExecutor;
    private boolean torchEnabled = false;
    private boolean captureInProgress = false;
    private boolean activityDestroyed = false;
    private boolean waitingForPermissionSettings = false;
    private int cameraStartGeneration = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        cameraExecutor = Executors.newSingleThreadExecutor();
        buildInterface();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED) {
            startCamera();
        } else {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
        }
    }

    private void buildInterface() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(7, 12, 22));

        previewView = new PreviewView(this);
        previewView.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        root.addView(previewView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        LinearLayout overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setPadding(dp(18), dp(20), dp(18), dp(22));
        overlay.setGravity(Gravity.CENTER_HORIZONTAL);
        FrameLayout.LayoutParams overlayParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        root.addView(overlay, overlayParams);

        TextView title = new TextView(this);
        title.setText("NEXUS DEV  ·  КАМЕРА");
        title.setTextColor(Color.WHITE);
        title.setTextSize(16);
        title.setGravity(Gravity.CENTER);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        overlay.addView(title, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(42)));

        statusView = new TextView(this);
        statusView.setText("Подготовка камеры…");
        statusView.setTextColor(Color.rgb(190, 211, 235));
        statusView.setTextSize(12);
        statusView.setGravity(Gravity.CENTER);
        overlay.addView(statusView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(34)));

        permissionButton = makeButton("Повторить запрос доступа к камере");
        permissionButton.setVisibility(View.GONE);
        permissionButton.setOnClickListener(v -> requestCameraPermissionOrOpenSettings());
        overlay.addView(permissionButton, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(46)));

        View spacer = new View(this);
        overlay.addView(spacer, new LinearLayout.LayoutParams(1, 0, 1));

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        switchCameraButton = makeButton("↻ Камера");
        switchCameraButton.setEnabled(false);
        switchCameraButton.setOnClickListener(v -> {
            cameraSelector = cameraSelector == CameraSelector.DEFAULT_BACK_CAMERA
                    ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA;
            startCamera();
        });
        flashButton = makeButton("⚡ Вспышка");
        flashButton.setEnabled(false);
        flashButton.setOnClickListener(v -> toggleTorch());
        controls.addView(switchCameraButton, weightedButton());
        controls.addView(flashButton, weightedButton());
        overlay.addView(controls, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(54)));

        captureButton = makeButton("●   СДЕЛАТЬ СНИМОК");
        captureButton.setEnabled(false);
        captureButton.setTextSize(16);
        captureButton.setOnClickListener(v -> capturePhoto());
        LinearLayout.LayoutParams captureParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(60));
        captureParams.topMargin = dp(12);
        overlay.addView(captureButton, captureParams);

        Button cancelButton = makeButton("Закрыть");
        cancelButton.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(39, 52, 74)));
        cancelButton.setOnClickListener(v -> {
            setResult(RESULT_CANCELED);
            finish();
        });
        LinearLayout.LayoutParams cancelParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(46));
        cancelParams.topMargin = dp(8);
        overlay.addView(cancelButton, cancelParams);

        setContentView(root);
    }

    private Button makeButton(String label) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextColor(Color.WHITE);
        button.setAllCaps(false);
        button.setTextSize(13);
        button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(28, 113, 151)));
        return button;
    }

    private LinearLayout.LayoutParams weightedButton() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(48), 1f);
        params.setMargins(dp(4), 0, dp(4), 0);
        return params;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void requestCameraPermissionOrOpenSettings() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED) {
            permissionButton.setVisibility(View.GONE);
            startCamera();
            return;
        }
        if (shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
            return;
        }
        android.content.Intent settings = new android.content.Intent(
                android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.fromParts("package", getPackageName(), null));
        try {
            waitingForPermissionSettings = true;
            startActivity(settings);
        } catch (Exception error) {
            waitingForPermissionSettings = false;
            statusView.setText("Открой настройки приложения и разреши доступ к камере.");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (waitingForPermissionSettings) {
            waitingForPermissionSettings = false;
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                permissionButton.setVisibility(View.GONE);
                startCamera();
            }
        }
    }

    private void startCamera() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            permissionButton.setVisibility(View.VISIBLE);
            return;
        }
        permissionButton.setVisibility(View.GONE);

        final int generation = ++cameraStartGeneration;
        statusView.setText("Подключение камеры…");
        camera = null;
        imageCapture = null;
        if (captureButton != null) captureButton.setEnabled(false);
        if (switchCameraButton != null) switchCameraButton.setEnabled(false);
        if (flashButton != null) flashButton.setEnabled(false);
        com.google.common.util.concurrent.ListenableFuture<ProcessCameraProvider> future =
                ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()
                    || generation != cameraStartGeneration) return;
            try {
                cameraProvider = future.get();
                Preview preview = new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());

                imageCapture = new ImageCapture.Builder()
                        .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                        .setJpegQuality(85)
                        .build();

                cameraProvider.unbindAll();
                camera = cameraProvider.bindToLifecycle(this, cameraSelector, preview, imageCapture);
                torchEnabled = false;
                captureButton.setEnabled(true);
                switchCameraButton.setEnabled(true);
                flashButton.setEnabled(camera.getCameraInfo().hasFlashUnit());
                statusView.setText(cameraSelector == CameraSelector.DEFAULT_BACK_CAMERA
                        ? "Основная камера готова" : "Фронтальная камера готова");
            } catch (Exception error) {
                camera = null;
                imageCapture = null;
                captureButton.setEnabled(false);
                switchCameraButton.setEnabled(false);
                flashButton.setEnabled(false);
                statusView.setText("Не удалось запустить камеру: " + error.getClass().getSimpleName());
                Toast.makeText(this, "Проверьте доступ к камере и повторите попытку", Toast.LENGTH_LONG).show();
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void toggleTorch() {
        if (camera == null || !camera.getCameraInfo().hasFlashUnit()) {
            Toast.makeText(this, "Вспышка недоступна на этой камере", Toast.LENGTH_SHORT).show();
            return;
        }
        torchEnabled = !torchEnabled;
        camera.getCameraControl().enableTorch(torchEnabled);
        statusView.setText(torchEnabled ? "Вспышка включена" : "Вспышка выключена");
    }

    private void capturePhoto() {
        if (captureInProgress) {
            Toast.makeText(this, "Снимок уже сохраняется", Toast.LENGTH_SHORT).show();
            return;
        }
        if (imageCapture == null) {
            Toast.makeText(this, "Камера ещё не готова", Toast.LENGTH_SHORT).show();
            return;
        }
        File directory = getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES);
        if (directory == null) directory = getCacheDir();
        if (!directory.exists() && !directory.mkdirs()) {
            statusView.setText("Не удалось создать папку для снимка");
            return;
        }
        String stamp = new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date());
        File photo = new File(directory, "NEXUS_" + stamp + "_" + System.currentTimeMillis() + ".jpg");
        ImageCapture.OutputFileOptions options = new ImageCapture.OutputFileOptions.Builder(photo).build();
        statusView.setText("Сохраняю снимок…");
        captureInProgress = true;
        imageCapture.takePicture(options, cameraExecutor, new ImageCapture.OnImageSavedCallback() {
            @Override
            public void onImageSaved(ImageCapture.OutputFileResults result) {
                runOnUiThread(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()) {
                        photo.delete();
                        return;
                    }
                    android.content.Intent data = new android.content.Intent();
                    data.putExtra(EXTRA_IMAGE_PATH, photo.getAbsolutePath());
                    setResult(RESULT_OK, data);
                    finish();
                });
            }

            @Override
            public void onError(ImageCaptureException error) {
                runOnUiThread(() -> {
                    photo.delete();
                    if (activityDestroyed || isFinishing() || isDestroyed()) return;
                    captureInProgress = false;
                    statusView.setText("Ошибка съёмки: " + error.getMessage());
                });
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startCamera();
            } else {
                statusView.setText("Нет разрешения на камеру. Повтори запрос или открой настройки приложения.");
                permissionButton.setText(shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)
                        ? "Повторить запрос доступа" : "Открыть настройки приложения");
                permissionButton.setVisibility(View.VISIBLE);
                if (captureButton != null) captureButton.setEnabled(false);
                if (switchCameraButton != null) switchCameraButton.setEnabled(false);
                if (flashButton != null) flashButton.setEnabled(false);
            }
        }
    }

    @Override
    protected void onDestroy() {
        activityDestroyed = true;
        cameraStartGeneration++;
        if (cameraProvider != null) cameraProvider.unbindAll();
        if (cameraExecutor != null) cameraExecutor.shutdown();
        super.onDestroy();
    }
}
