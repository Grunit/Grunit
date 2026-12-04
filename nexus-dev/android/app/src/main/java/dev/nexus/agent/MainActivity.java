package dev.nexus.agent;

import android.app.Activity;
import android.os.Build;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import androidx.exifinterface.media.ExifInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.provider.DocumentsContract;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.io.File;
import java.io.FileOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import android.os.StatFs;
import java.io.DataInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.Locale;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public final class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 2404;
    private static final int CAMERA_REQUEST = 2407;
    private static final int MODEL_PICKER_REQUEST = 2405;
    private static final int WORKSPACE_PICKER_REQUEST = 2406;
    private static final int MMPROJ_PICKER_REQUEST = 2408;
    private static final long MAX_MMPROJ_BYTES = 2L * 1024L * 1024L * 1024L;
    private static final String WORKSPACE_PREFS = "nexus_workspace";
    private static final String PREFS = "nexus_model";
    private static final String DEFAULT_MODEL_URL = "https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf";
    private static final String DEFAULT_MODEL_FILE = "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf";
    private static final long MIN_MODEL_BYTES = 100L * 1024L * 1024L;
    private static final long MAX_MODEL_BYTES = 10L * 1024L * 1024L * 1024L;
    private volatile boolean modelDownloadInProgress = false;
    private volatile boolean modelDownloadCancelled = false;
    private volatile HttpURLConnection activeModelDownloadConnection;
    private final Object modelDownloadLock = new Object();
    private volatile boolean modelDownloadCommitted = false;
    private static final int WORKSPACE_MAX_DEPTH = 5;
    private static final int WORKSPACE_MAX_FILES = 200;
    private static final int WORKSPACE_MAX_FILE_BYTES = 128 * 1024;
    private static final int WORKSPACE_MAX_TOTAL_BYTES = 2 * 1024 * 1024;
    private volatile WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static boolean nativeLoaded;
    private volatile boolean visionReadyInMemory = false;
    static {
        try {
            System.loadLibrary("nexus_native");
            nativeLoaded = true;
        } catch (UnsatisfiedLinkError error) {
            nativeLoaded = false;
        }
    }
    private static native String nativeInspectModel(int fileDescriptor);
    private static native String nativeLoadModel(int fileDescriptor, String nativeLibraryDir, int contextSize, String mmprojPath);
    private static native String nativeGenerateImage(byte[] imageBytes, String prompt, int maxTokens);
    private interface GenerationCallback {
        void onChunk(String chunk);
        void onProgress(String message);
    }
    private static native String nativeGenerate(String prompt, int maxTokens, GenerationCallback callback);
    private static native void nativeReleaseModel();
    // Bound pending AI tasks so repeated UI/bridge calls cannot grow an unbounded queue.
    private final ExecutorService inferenceExecutor = new ThreadPoolExecutor(
            1, 1, 0L, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(8),
            new ThreadPoolExecutor.AbortPolicy());
    private final ExecutorService imageProcessingExecutor = new ThreadPoolExecutor(
            1, 1, 0L, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1),
            new ThreadPoolExecutor.AbortPolicy());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        webView.addJavascriptInterface(new AndroidBridge(), "NexusAndroid");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST);
                    return true;
                } catch (android.content.ActivityNotFoundException error) {
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
            }
        });
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
        // Move an already downloaded model to the persistent phone folder after upgrades.
        try {
            inferenceExecutor.execute(() -> migratePreviouslySelectedModel());
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // The normal model download path can still perform migration on demand.
        }
    }

    private void migratePreviouslySelectedModel() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String savedPath = prefs.getString("path", "");
        if (savedPath == null || savedPath.isEmpty() || !prefs.getString("uri", "").isEmpty()) return;
        File previous = new File(savedPath);
        File legacyDirectory = new File(getFilesDir(), "models");
        try {
            if (!previous.isFile() || !previous.getCanonicalFile().getParentFile()
                    .equals(legacyDirectory.getCanonicalFile()) || !isValidGgufModelFile(previous)) return;
            File destination = new File(getPersistentModelDirectory(), previous.getName());
            copyModelIfMissing(previous, destination);
            if (isValidGgufModelFile(destination)) {
                prefs.edit().putString("path", destination.getAbsolutePath())
                        .putString("name", destination.getName())
                        .putLong("size", destination.length()).apply();
                publishModelStatus(modelStatus("selected",
                        "GGUF сохранён в постоянной папке телефона: Android/data/dev.nexus.agent/files/Documents/NEXUS/Models"));
            }
        } catch (Exception error) {
            publishModelStatus(modelStatus("error",
                    "Не удалось перенести модель в постоянную папку: " + error.getMessage()));
        }
    }

    private final class AndroidBridge {
        @JavascriptInterface
        public void openCamera() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(MainActivity.this, CameraActivity.class), CAMERA_REQUEST);
                } catch (Exception error) {
                    publishCameraResult(null, "Не удалось открыть камеру: " + error.getClass().getSimpleName());
                }
            });
        }

        @JavascriptInterface
        public void chooseMmproj() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivityForResult(intent, MMPROJ_PICKER_REQUEST);
                } catch (android.content.ActivityNotFoundException error) {
                    publishMmprojStatus(mmprojStatus("error", "Системный выбор mmproj недоступен"));
                }
            });
        }

        @JavascriptInterface
        public String getMmprojStatus() {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            String path = prefs.getString("mmproj_path", "");
            File file = path.isEmpty() ? null : new File(path);
            if (file == null || !file.isFile() || file.length() < 8) {
                return mmprojStatus("missing", "Vision mmproj ещё не выбран").toString();
            }
            JSONObject status = mmprojStatus("selected",
                    "mmproj скопирован в память приложения; совместимость с моделью ещё не проверена");
            try {
                status.put("name", prefs.getString("mmproj_name", file.getName()));
                status.put("size", file.length());
                status.put("sha256", prefs.getString("mmproj_sha256", ""));
                status.put("inferenceReady", prefs.getBoolean("vision_ready", false) && visionReadyInMemory);
                status.put("message", prefs.getString("vision_message",
                        "mmproj скопирован; нажми «Загрузить в память» для проверки совместимости"));
            } catch (JSONException ignored) { }
            return status.toString();
        }

        @JavascriptInterface
        public void chooseWorkspace() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try {
                    startActivityForResult(intent, WORKSPACE_PICKER_REQUEST);
                } catch (android.content.ActivityNotFoundException error) {
                    publishWorkspaceStatus(workspaceStatus("error", "Системный выбор папки недоступен"));
                }
            });
        }

        @JavascriptInterface
        public void scanWorkspace() {
            if (!enqueueInference(() -> {
                try { publishWorkspaceScan(scanWorkspaceFiles()); }
                catch (Exception error) { publishWorkspaceScan(workspaceScanError("Не удалось прочитать проект: " + error.getClass().getSimpleName())); }
            })) publishWorkspaceScan(workspaceScanError("Обработчик задач уже остановлен"));
        }

        @JavascriptInterface
        public void applyWorkspaceUpdates(String payload, boolean approved) {
            if (!approved) {
                publishWorkspaceApply(workspaceApplyResult(false, "Требуется явное подтверждение пользователя", 0, false));
                return;
            }
            if (payload == null || payload.length() > 120000) {
                publishWorkspaceApply(workspaceApplyResult(false, "Предложение превышает безопасный лимит", 0, false));
                return;
            }
            if (!enqueueInference(() -> {
                try {
                    publishWorkspaceApply(applyWorkspaceUpdatesInternal(payload));
                } catch (Exception error) {
                    publishWorkspaceApply(workspaceApplyResult(false,
                            "Изменения не применены: " + error.getMessage(), 0, false));
                }
            })) publishWorkspaceApply(workspaceApplyResult(false, "Обработчик задач уже остановлен", 0, false));
        }

        @JavascriptInterface
        public String getWorkspaceStatus() {
            SharedPreferences prefs = getSharedPreferences(WORKSPACE_PREFS, MODE_PRIVATE);
            String uri = prefs.getString("uri", "");
            JSONObject status = workspaceStatus(uri.isEmpty() ? "missing" : "selected",
                    uri.isEmpty() ? "Папка проекта не выбрана" : "Рабочая папка подключена");
            try {
                status.put("name", prefs.getString("name", ""));
                status.put("uri", uri);
            } catch (JSONException ignored) { }
            return status.toString();
        }

        @JavascriptInterface
        public String getDeviceProfile() {
            JSONObject profile = new JSONObject();
            try {
                android.app.ActivityManager manager = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
                android.app.ActivityManager.MemoryInfo memory = new android.app.ActivityManager.MemoryInfo();
                manager.getMemoryInfo(memory);
                profile.put("totalRamBytes", memory.totalMem);
                profile.put("availableRamBytes", memory.availMem);
                profile.put("lowMemory", memory.lowMemory);
                profile.put("cpuCores", Runtime.getRuntime().availableProcessors());
                profile.put("abis", android.os.Build.SUPPORTED_ABIS);
                profile.put("sdk", android.os.Build.VERSION.SDK_INT);
                profile.put("device", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
                if (android.os.Build.VERSION.SDK_INT >= 29) {
                    android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
                    profile.put("thermalStatus", power.getCurrentThermalStatus());
                } else profile.put("thermalStatus", -1);
                profile.put("ok", true);
            } catch (Exception error) { try { profile.put("ok", false); } catch (JSONException ignored) {} }
            return profile.toString();
        }

        @JavascriptInterface
        public void downloadDefaultModel(String modelId) {
            if (!"fast".equals(modelId) && !"balanced".equals(modelId) && !"pro".equals(modelId)) {
                publishModelDownloadStatus("error", 0, 0, 0, "Неизвестный вариант модели");
                return;
            }
            boolean alreadyRunning;
            synchronized (modelDownloadLock) {
                alreadyRunning = modelDownloadInProgress || !ModelDownloadService.tryBeginTransfer();
                if (!alreadyRunning) {
                    modelDownloadCancelled = false;
                    modelDownloadCommitted = false;
                    modelDownloadInProgress = true;
                }
            }
            if (alreadyRunning) {
                SharedPreferences saved = getSharedPreferences(PREFS, MODE_PRIVATE);
                publishModelDownloadStatus(
                        saved.getString("download_state", "downloading"),
                        saved.getInt("download_percent", 0),
                        saved.getLong("download_received", 0L),
                        saved.getLong("download_total", 0L),
                        saved.getString("download_message", "Загрузка уже выполняется"));
                return;
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("model_id", modelId).putBoolean("resume_pending", true).apply();
            try {
                Intent serviceIntent = new Intent(MainActivity.this, ModelDownloadService.class);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }
            } catch (RuntimeException serviceError) {
                synchronized (modelDownloadLock) {
                    modelDownloadInProgress = false;
                    modelDownloadCancelled = false;
                    modelDownloadCommitted = false;
                }
                ModelDownloadService.finishTransfer();
                publishModelDownloadStatus("error", 0, 0, 0,
                        "Не удалось запустить фоновую загрузку: " + serviceError.getMessage());
                return;
            }
            if (!enqueueInference(() -> downloadDefaultModelFile(modelId))) {
                synchronized (modelDownloadLock) {
                    modelDownloadInProgress = false;
                    modelDownloadCancelled = false;
                    modelDownloadCommitted = false;
                }
                ModelDownloadService.finishTransfer();
                publishModelDownloadStatus("error", 0, 0, 0, "Загрузчик уже остановлен. Перезапусти приложение");
                getApplicationContext().stopService(new Intent(getApplicationContext(), ModelDownloadService.class));
            }
        }

        @JavascriptInterface
        public void resumeInterruptedModelDownload() {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            if (!prefs.getBoolean("resume_pending", false)) return;
            String modelId = prefs.getString("model_id", "");
            String fileName;
            if ("fast".equals(modelId)) fileName = DEFAULT_MODEL_FILE;
            else if ("balanced".equals(modelId)) fileName = "qwen2.5-coder-3b-instruct-q4_k_m.gguf";
            else if ("pro".equals(modelId)) fileName = "qwen2.5-coder-7b-instruct-q4_k_m.gguf";
            else return;
            if (!enqueueInference(() -> {
                try {
                    File directory = getPersistentModelDirectory();
                    File target = new File(directory, fileName);
                    File partial = new File(directory, fileName + ".part");
                    if (isValidGgufModelFile(target)) {
                        prefs.edit().putBoolean("resume_pending", false).apply();
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                                .putString("path", target.getAbsolutePath()).putString("uri", "")
                                .putString("name", fileName).putLong("size", target.length()).apply();
                        publishModelDownloadStatus("complete", 100, target.length(), target.length(),
                                "Модель найдена в постоянной папке телефона. Повторное скачивание не требуется.");
                        publishModelStatus(modelStatus("selected", "Сохранённая модель найдена"));
                        return;
                    }
                    if (partial.isFile() && partial.length() > 0) {
                        publishModelDownloadStatus("paused", 0, partial.length(), 0,
                                "Найдена незавершённая загрузка. Автоматически продолжаю с " + formatBytes(partial.length()));
                        downloadDefaultModel(modelId);
                    } else {
                        prefs.edit().putBoolean("resume_pending", false).apply();
                    }
                } catch (Exception error) {
                    publishModelDownloadStatus("error", 0, 0, 0,
                            "Не удалось проверить постоянную папку моделей: " + error.getMessage());
                }
            })) {
                publishModelDownloadStatus("error", 0, 0, 0, "Не удалось запустить проверку сохранённой модели");
            }
        }

        @JavascriptInterface
        public void cancelModelDownload() {
            boolean cancelling;
            HttpURLConnection connection;
            synchronized (modelDownloadLock) {
                cancelling = modelDownloadInProgress && !modelDownloadCommitted;
                if (cancelling) modelDownloadCancelled = true;
                connection = activeModelDownloadConnection;
            }
            if (!cancelling) {
                publishModelDownloadStatus("idle", 0, 0, 0, modelDownloadCommitted ? "Модель уже установлена" : "Сейчас нет активной загрузки");
                return;
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("resume_pending", true).apply();
            if (connection != null) connection.disconnect();
            publishModelDownloadStatus("cancelling", 0, 0, 0, "Приостанавливаю загрузку; скачанные данные сохранятся и будут доступны для продолжения.");
        }

        @JavascriptInterface
        public void chooseModel() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try {
                    startActivityForResult(intent, MODEL_PICKER_REQUEST);
                } catch (android.content.ActivityNotFoundException error) {
                    publishModelStatus(modelStatus("error", "Не найден системный выбор файлов"));
                }
            });
        }

        @JavascriptInterface
        public void loadModel() {
            if (!enqueueInference(() -> {
                SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
                String path = prefs.getString("path", "");
                String uriText = prefs.getString("uri", "");
                if (path.isEmpty() && uriText.isEmpty()) {
                    publishInferenceStatus(inferenceError("Сначала установи модель или импортируй GGUF"));
                    return;
                }
                if (!nativeLoaded) {
                    publishInferenceStatus(inferenceError("Нативный движок не загружен"));
                    return;
                }
                try (ParcelFileDescriptor descriptor = openStoredModelDescriptor(path, uriText)) {
                    if (descriptor == null) throw new IllegalStateException("Файл модели недоступен");
                    String result = loadNativeModel(descriptor);
                    publishInferenceStatus(result);
                } catch (Exception error) {
                    publishInferenceStatus(inferenceError("Ошибка загрузки: " + error.getClass().getSimpleName()));
                }
            })) publishInferenceStatus(inferenceError("Обработчик задач уже остановлен"));
        }

        @JavascriptInterface
        public void generate(String prompt) {
            if (!enqueueInference(() -> {
                try {
                    publishInferenceProgress("generating", "Модель обрабатывает запрос и формирует токены");
                    String result = nativeGenerate(prompt, chooseAutoOutputTokens(prompt), new GenerationCallback() {
                        @Override public void onChunk(String chunk) { publishGeneratedChunk(chunk); }
                        @Override public void onProgress(String message) {
                            publishInferenceProgress("generating", message);
                        }
                    });
                    publishGenerated(result);
                } catch (Exception error) {
                    publishGenerated(inferenceError("Ошибка генерации: " + error.getClass().getSimpleName()));
                }
            })) publishGenerated(inferenceError("Обработчик задач уже остановлен"));
        }

        @JavascriptInterface
        public void analyzeImage(String dataUrl, String prompt) {
            if (!nativeLoaded) {
                publishVisionResult(inferenceError("Нативный движок недоступен"));
                return;
            }
            if (!visionReadyInMemory) {
                publishVisionResult(inferenceError("Vision-модель не загружена в текущем сеансе. Нажми «Загрузить в память» после выбора GGUF + mmproj"));
                return;
            }
            if (dataUrl == null || dataUrl.length() > 2500000 || !dataUrl.startsWith("data:image/")) {
                publishVisionResult(inferenceError("Изображение отсутствует или превышает лимит передачи"));
                return;
            }
            if (prompt == null || prompt.trim().isEmpty()
                    || prompt.getBytes(StandardCharsets.UTF_8).length > 10000) {
                publishVisionResult(inferenceError("Введи вопрос к изображению (до 10 КБ)"));
                return;
            }
            int comma = dataUrl.indexOf(',');
            if (comma < 0) {
                publishVisionResult(inferenceError("Некорректный формат изображения"));
                return;
            }
            final byte[] imageBytes;
            try {
                imageBytes = android.util.Base64.decode(dataUrl.substring(comma + 1), android.util.Base64.DEFAULT);
            } catch (IllegalArgumentException error) {
                publishVisionResult(inferenceError("Не удалось декодировать JPEG"));
                return;
            }
            if (imageBytes.length == 0 || imageBytes.length > 1800 * 1024) {
                publishVisionResult(inferenceError("Размер изображения после декодирования превышает 1,8 МБ"));
                return;
            }
            try {
                inferenceExecutor.execute(() -> {
                    try {
                        publishVisionResult(nativeGenerateImage(imageBytes, prompt.trim(), 256));
                    } catch (Exception error) {
                        publishVisionResult(inferenceError("Ошибка анализа изображения: " + error.getClass().getSimpleName()));
                    }
                });
            } catch (java.util.concurrent.RejectedExecutionException error) {
                publishVisionResult(inferenceError("Обработчик анализа изображения уже остановлен"));
            }
        }

        @JavascriptInterface
        public void generateProposal(String prompt) {
            if (!enqueueInference(() -> {
                try {
                    if (prompt == null || prompt.getBytes(StandardCharsets.UTF_8).length > 10000) {
                        publishGenerated(inferenceError("Запрос предложения превышает 10 КБ"));
                        return;
                    }
                    publishInferenceProgress("generating", "Подготавливаю контекст для предложения изменений");
                    String result = nativeGenerate(prompt, chooseAutoOutputTokens(prompt), new GenerationCallback() {
                        @Override public void onChunk(String chunk) { publishGeneratedChunk(chunk); }
                        @Override public void onProgress(String message) {
                            publishInferenceProgress("generating", message);
                        }
                    });
                    publishGenerated(result);
                } catch (Exception error) {
                    publishGenerated(inferenceError("Ошибка подготовки изменений: " + error.getClass().getSimpleName()));
                }
            })) publishGenerated(inferenceError("Обработчик задач уже остановлен"));
        }

        @JavascriptInterface
        public String getModelDownloadStatus() {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            JSONObject status = new JSONObject();
            try {
                status.put("state", prefs.getString("download_state", "idle"));
                status.put("percent", prefs.getInt("download_percent", 0));
                status.put("received", prefs.getLong("download_received", 0L));
                status.put("total", prefs.getLong("download_total", 0L));
                status.put("message", prefs.getString("download_message", ""));
                status.put("active", ModelDownloadService.isTransferActive());
            } catch (JSONException ignored) { }
            return status.toString();
        }

        @JavascriptInterface
        public String getModelStatus() {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            String path = prefs.getString("path", "");
            String uri = prefs.getString("uri", "");
            if (!path.isEmpty()) {
                File modelFile = new File(path);
                if (!modelFile.isFile() || modelFile.length() < MIN_MODEL_BYTES) {
                    return modelStatus("missing", "Загруженный файл модели не найден или повреждён").toString();
                }
                JSONObject status = modelStatus("selected", "Модель установлена в памяти приложения");
                try {
                    status.put("name", prefs.getString("name", DEFAULT_MODEL_FILE));
                    status.put("size", modelFile.length());
                    status.put("uri", Uri.fromFile(modelFile).toString());
                    status.put("sha256", prefs.getString("sha256", ""));
                    status.put("inference", false);
                    status.put("nativeBridge", nativeLoaded);
                    JSONObject inspection = new JSONObject();
                    inspection.put("available", nativeLoaded);
                    inspection.put("seekable", true);
                    inspection.put("signature", true);
                    inspection.put("runtime", nativeLoaded ? "llama.cpp" : "unavailable");
                    status.put("nativeInspection", inspection);
                } catch (JSONException ignored) { }
                return status.toString();
            }
            if (uri.isEmpty()) return modelStatus("missing", "Модель ещё не установлена").toString();
            JSONObject status = modelStatus("selected", "Файл выбран и доступен приложению");
            try {
                status.put("name", prefs.getString("name", "model.gguf"));
                status.put("size", prefs.getLong("size", 0));
                status.put("uri", uri);
                status.put("inference", false);
                status.put("nativeBridge", nativeLoaded);
                status.put("nativeInspection", inspectNativeModel(Uri.parse(uri)));
            } catch (JSONException ignored) { }
            return status.toString();
        }
    }

    private ParcelFileDescriptor openStoredModelDescriptor(String path, String uriText) throws Exception {
        if (path != null && !path.isEmpty()) {
            return ParcelFileDescriptor.open(new File(path), ParcelFileDescriptor.MODE_READ_ONLY);
        }
        if (uriText == null || uriText.isEmpty()) return null;
        return getContentResolver().openFileDescriptor(Uri.parse(uriText), "r");
    }

    private boolean isValidGgufModelFile(File file) {
        if (file == null || !file.isFile() ||
                file.length() < MIN_MODEL_BYTES || file.length() > MAX_MODEL_BYTES) {
            return false;
        }
        byte[] header = new byte[8];
        try (DataInputStream input = new DataInputStream(new java.io.FileInputStream(file))) {
            input.readFully(header);
        } catch (java.io.IOException error) {
            return false;
        }
        long version = ((long) header[4] & 0xff)
                | (((long) header[5] & 0xff) << 8)
                | (((long) header[6] & 0xff) << 16)
                | (((long) header[7] & 0xff) << 24);
        return header[0] == 'G' && header[1] == 'G' && header[2] == 'U' && header[3] == 'F'
                && version >= 2 && version <= 3;
    }

    /**
     * Keeps downloaded GGUF files outside the APK's private internal directory.
     * Android preserves this app-specific external directory across in-place APK updates.
     * Existing installations are migrated once from files/models without deleting the source.
     */
    private File getPersistentModelDirectory() throws java.io.IOException {
        File externalRoot = getExternalFilesDir(android.os.Environment.DIRECTORY_DOCUMENTS);
        File modelDirectory = externalRoot == null
                ? new File(getFilesDir(), "models")
                : new File(externalRoot, "NEXUS/Models");
        if (!modelDirectory.exists() && !modelDirectory.mkdirs()) {
            throw new java.io.IOException("Не удалось создать папку NEXUS/Models");
        }

        File legacyDirectory = new File(getFilesDir(), "models");
        if (externalRoot != null && legacyDirectory.isDirectory()
                && !legacyDirectory.getCanonicalFile().equals(modelDirectory.getCanonicalFile())) {
            String[] modelNames = {
                    DEFAULT_MODEL_FILE,
                    "qwen2.5-coder-3b-instruct-q4_k_m.gguf",
                    "qwen2.5-coder-7b-instruct-q4_k_m.gguf"
            };
            for (String name : modelNames) {
                copyModelIfMissing(new File(legacyDirectory, name), new File(modelDirectory, name));
                copyModelIfMissing(new File(legacyDirectory, name + ".part"),
                        new File(modelDirectory, name + ".part"));
                copyModelIfMissing(new File(legacyDirectory, name + ".bak"),
                        new File(modelDirectory, name + ".bak"));
            }
        }
        return modelDirectory;
    }

    private void copyModelIfMissing(File source, File destination) throws java.io.IOException {
        if (!source.isFile() || destination.exists()) return;
        File temporary = new File(destination.getParentFile(), destination.getName() + ".migrating");
        if (temporary.exists() && !temporary.delete()) {
            throw new java.io.IOException("Не удалось очистить временную копию модели");
        }
        try (java.io.FileInputStream input = new java.io.FileInputStream(source);
             FileOutputStream output = new FileOutputStream(temporary)) {
            byte[] buffer = new byte[1024 * 1024];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            output.getFD().sync();
        } catch (java.io.IOException error) {
            temporary.delete();
            throw error;
        }
        if (temporary.length() != source.length() || !temporary.renameTo(destination)) {
            temporary.delete();
            throw new java.io.IOException("Не удалось перенести GGUF в постоянную папку телефона");
        }
    }

    private void downloadDefaultModelFile(String modelId) {
        File partial = null;
        HttpURLConnection connection = null;
        try {
            publishModelDownloadStatus("checking", 0, 0, 0, "Проверяю свободное место…");
            File modelDirectory = getPersistentModelDirectory();
            if (!modelDirectory.exists() && !modelDirectory.mkdirs()) {
                throw new IllegalStateException("Не удалось создать каталог моделей");
            }
            String modelUrl;
            String modelFileName;
            long minFree;
            if ("fast".equals(modelId)) {
                modelUrl = DEFAULT_MODEL_URL;
                modelFileName = DEFAULT_MODEL_FILE;
                minFree = 1350L * 1024L * 1024L;
            } else if ("balanced".equals(modelId)) {
                modelUrl = "https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/qwen2.5-coder-3b-instruct-q4_k_m.gguf";
                modelFileName = "qwen2.5-coder-3b-instruct-q4_k_m.gguf";
                minFree = 2500L * 1024L * 1024L;
            } else {
                modelUrl = "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf";
                modelFileName = "qwen2.5-coder-7b-instruct-q4_k_m.gguf";
                minFree = 5200L * 1024L * 1024L;
            }
            File target = new File(modelDirectory, modelFileName);
            partial = new File(modelDirectory, modelFileName + ".part");
            File backup = new File(modelDirectory, modelFileName + ".bak");
            // Recover only a backup that still passes the same GGUF checks as a download.
            if (!target.exists() && backup.exists()) {
                if (isValidGgufModelFile(backup)) {
                    if (!backup.renameTo(target)) {
                        throw new IllegalStateException("Не удалось восстановить предыдущую модель после прерванной замены");
                    }
                } else if (!backup.delete()) {
                    throw new IllegalStateException("Не удалось удалить повреждённую резервную копию модели");
                }
            }
            if (target.exists()) {
                if (isValidGgufModelFile(target)) {
                    String existingHash = sha256File(target);
                    // A valid installed model wins over any stale backup.
                    if (backup.exists() && !backup.delete()) {
                        throw new IllegalStateException("Не удалось очистить устаревшую резервную копию модели");
                    }
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                            .putString("path", target.getAbsolutePath()).putString("uri", "")
                            .putString("name", modelFileName).putLong("size", target.length())
                            .putString("sha256", existingHash).putBoolean("resume_pending", false).apply();
                    publishModelDownloadStatus("complete", 100, target.length(), target.length(),
                            "Модель уже установлена. Повторное скачивание не требуется.");
                    publishModelStatus(modelStatus("selected", "Выбранная модель уже установлена"));
                    if (nativeLoaded) {
                        try (ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(target, ParcelFileDescriptor.MODE_READ_ONLY)) {
                            publishInferenceStatus(loadNativeModel(descriptor));
                        }
                    } else {
                        publishInferenceStatus(inferenceError("Файл установлен, но нативный движок llama.cpp недоступен"));
                    }
                    return;
                }
                if (!target.delete()) {
                    throw new IllegalStateException("Существующий файл модели повреждён и не удаляется");
                }
                // Restore a valid backup before downloading; never promote a truncated backup.
                if (backup.exists()) {
                    if (isValidGgufModelFile(backup)) {
                        if (!backup.renameTo(target)) {
                            throw new IllegalStateException("Не удалось восстановить резервную копию предыдущей модели");
                        }
                    } else if (!backup.delete()) {
                        throw new IllegalStateException("Не удалось удалить повреждённую резервную копию модели");
                    }
                }
            }
            long resumeOffset = partial.isFile() ? partial.length() : 0L;
            StatFs storage = new StatFs(modelDirectory.getAbsolutePath());
            long requiredFreeBeforeRequest = Math.max(64L * 1024L * 1024L, minFree - Math.min(minFree, resumeOffset));
            if (storage.getAvailableBytes() < requiredFreeBeforeRequest) {
                throw new IllegalStateException("Для продолжения выбранной модели требуется ещё не менее "
                        + (requiredFreeBeforeRequest / (1024L * 1024L)) + " МБ свободного места. Освободи память и повтори.");
            }
            publishModelDownloadStatus("connecting", 0, 0, 0, "Подключаюсь к официальному репозиторию Qwen…");
            connection = (HttpURLConnection) new URL(modelUrl).openConnection();
            synchronized (modelDownloadLock) {
                if (modelDownloadCancelled) throw new java.io.IOException("Загрузка отменена");
                activeModelDownloadConnection = connection;
            }
            if (resumeOffset > MAX_MODEL_BYTES) {
                if (!partial.delete()) throw new IllegalStateException("Не удалось удалить повреждённый временный файл");
                resumeOffset = 0L;
            }
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(60000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "NEXUS-DEV-Android/0.3");
            connection.setRequestProperty("Accept", "application/octet-stream");
            if (resumeOffset > 0) connection.setRequestProperty("Range", "bytes=" + resumeOffset + "-");
            int response = connection.getResponseCode();
            boolean appendPartial = resumeOffset > 0 && response == HttpURLConnection.HTTP_PARTIAL;
            if (response == HttpURLConnection.HTTP_PARTIAL && !appendPartial) {
                throw new IllegalStateException("Сервер вернул частичный ответ без запрошенного смещения");
            }
            if (appendPartial) {
                String contentRange = connection.getHeaderField("Content-Range");
                String expectedPrefix = "bytes " + resumeOffset + "-";
                if (contentRange == null || !contentRange.startsWith(expectedPrefix)) {
                    throw new IllegalStateException("Сервер возобновил загрузку с неверного смещения: "
                            + (contentRange == null ? "Content-Range отсутствует" : contentRange));
                }
            }
            if (response != HttpURLConnection.HTTP_OK && !appendPartial) {
                if (resumeOffset > 0 && response == HttpURLConnection.HTTP_OK) {
                    // The server ignored Range. Start a fresh file instead of appending a full response.
                    resumeOffset = 0L;
                } else {
                    throw new IllegalStateException("Сервер модели ответил HTTP " + response);
                }
            }
            long responseLength = connection.getContentLength();
            long total = appendPartial && responseLength > 0 ? resumeOffset + responseLength : responseLength;
            if (total > MAX_MODEL_BYTES || (total > 0 && total < MIN_MODEL_BYTES)) {
                throw new IllegalStateException("Неожиданный размер модели: " + total + " байт");
            }
            long available = new StatFs(modelDirectory.getAbsolutePath()).getAvailableBytes();
            long remainingBytes = total > 0 ? Math.max(0L, total - resumeOffset) : 0L;
            if (total > 0 && available < remainingBytes + 64L * 1024L * 1024L) {
                throw new IllegalStateException("Недостаточно свободного места для оставшейся части модели и резерва");
            }
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long received = resumeOffset;
            if (appendPartial && resumeOffset > 0) {
                try (InputStream existing = new java.io.FileInputStream(partial)) {
                    byte[] existingBuffer = new byte[1024 * 1024];
                    int existingCount;
                    long hashed = 0;
                    while ((existingCount = existing.read(existingBuffer)) != -1) {
                        digest.update(existingBuffer, 0, existingCount);
                        hashed += existingCount;
                    }
                    if (hashed != resumeOffset) throw new IllegalStateException("Временный файл изменился перед продолжением загрузки");
                }
            }
            long lastPublish = 0;
            publishModelDownloadStatus("downloading", total > 0 ? (int)Math.min(99, received * 100 / total) : 0,
                    received, total, received > 0 ? "Продолжаю загрузку с " + formatBytes(received) : "Загрузка началась…");
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(partial, appendPartial)) {
                byte[] buffer = new byte[1024 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (modelDownloadCancelled || Thread.currentThread().isInterrupted()) {
                        throw new java.io.IOException("Загрузка отменена");
                    }
                    output.write(buffer, 0, count);
                    digest.update(buffer, 0, count);
                    received += count;
                    if (received > MAX_MODEL_BYTES) throw new IllegalStateException("Файл превышает безопасный лимит 10 ГБ");
                    long now = android.os.SystemClock.elapsedRealtime();
                    if (now - lastPublish >= 800) {
                        int percent = total > 0 ? (int) Math.min(99, received * 100 / total) : 0;
                        publishModelDownloadStatus("downloading", percent, received, total,
                                "Загружено " + formatBytes(received) + (total > 0 ? " из " + formatBytes(total) : ""));
                        lastPublish = now;
                    }
                }
                output.flush();
                output.getFD().sync();
            }
            if (received < MIN_MODEL_BYTES || (total > 0 && received != total)) {
                throw new IllegalStateException("Загрузка неполная: получено " + received + " из " + total + " байт");
            }
            byte[] header = new byte[8];
            try (DataInputStream input = new DataInputStream(new java.io.FileInputStream(partial))) {
                input.readFully(header);
            }
            long version = ((long) header[4] & 0xff) | (((long) header[5] & 0xff) << 8)
                    | (((long) header[6] & 0xff) << 16) | (((long) header[7] & 0xff) << 24);
            if (header[0] != 'G' || header[1] != 'G' || header[2] != 'U' || header[3] != 'F'
                    || version < 2 || version > 3) {
                throw new IllegalStateException("Файл не прошёл проверку формата GGUF");
            }
            StringBuilder hash = new StringBuilder();
            for (byte value : digest.digest()) hash.append(String.format(Locale.ROOT, "%02x", value & 0xff));
            synchronized (modelDownloadLock) {
                if (modelDownloadCancelled || Thread.currentThread().isInterrupted()) {
                    throw new java.io.IOException("Загрузка отменена");
                }
                if (backup.exists() && !backup.delete()) {
                    throw new IllegalStateException("Не удалось очистить резервную копию предыдущей модели");
                }
                boolean hadPreviousModel = target.exists();
                if (hadPreviousModel && !target.renameTo(backup)) {
                    throw new IllegalStateException("Не удалось сохранить предыдущую модель перед заменой");
                }
                if (!partial.renameTo(target)) {
                    if (hadPreviousModel && !backup.renameTo(target)) {
                        throw new IllegalStateException("Не удалось установить новую модель и восстановить предыдущую копию");
                    }
                    throw new IllegalStateException("Не удалось сохранить скачанную модель; предыдущая модель восстановлена");
                }
                getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                        .putString("path", target.getAbsolutePath())
                        .putString("uri", "")
                        .putString("name", modelFileName)
                        .putLong("size", target.length())
                        .putString("sha256", hash.toString())
                        .putBoolean("resume_pending", false)
                        .apply();
                modelDownloadCommitted = true;
                activeModelDownloadConnection = null;
                if (hadPreviousModel) backup.delete();
            }
            publishModelDownloadStatus("complete", 100, received, total, "Модель скачана, заголовок GGUF проверен. SHA-256: " + hash);
            JSONObject status = modelStatus("selected", "Выбранная модель установлена");
            status.put("name", modelFileName);
            status.put("size", target.length());
            status.put("sha256", hash.toString());
            status.put("nativeBridge", nativeLoaded);
            publishModelStatus(status);
            if (nativeLoaded) {
                try (ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(target, ParcelFileDescriptor.MODE_READ_ONLY)) {
                    String loadResult = loadNativeModel(descriptor);
                    publishInferenceStatus(loadResult);
                }
            } else {
                publishInferenceStatus(inferenceError("Файл установлен, но нативный движок llama.cpp недоступен в этой сборке"));
            }
        } catch (Exception error) {
            long savedBytes = partial != null && partial.isFile() ? partial.length() : 0L;
            // A pause/cancel is resumable: keep the partial file and its resume marker.
            // A zero-byte or explicitly failed transfer without data is not resumable.
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putBoolean("resume_pending", savedBytes > 0).apply();
            if (modelDownloadCancelled || Thread.currentThread().isInterrupted()) {
                publishModelDownloadStatus("cancelled", 0, savedBytes, 0,
                        savedBytes > 0 ? "Загрузка приостановлена. Сохранено " + formatBytes(savedBytes) + "; продолжится при следующем запуске." : "Загрузка отменена.");
            } else {
                publishModelDownloadStatus("error", 0, savedBytes, 0,
                        "Не удалось завершить загрузку: " + error.getMessage()
                        + (savedBytes > 0 ? ". Сохранено " + formatBytes(savedBytes) + "; повторная попытка продолжит загрузку." : ""));
                publishModelStatus(modelStatus("error", "Установка модели не завершена"));
            }
        } finally {
            if (connection != null) connection.disconnect();
            synchronized (modelDownloadLock) {
                if (activeModelDownloadConnection == connection) activeModelDownloadConnection = null;
                modelDownloadInProgress = false;
                modelDownloadCancelled = false;
                modelDownloadCommitted = false;
            }
            ModelDownloadService.finishTransfer();
            getApplicationContext().stopService(new Intent(getApplicationContext(), ModelDownloadService.class));
        }
    }

    private String formatBytes(long bytes) {
        if (bytes < 1024L * 1024L) return (bytes / 1024L) + " КБ";
        return String.format(Locale.ROOT, "%.2f ГБ", bytes / (1024.0 * 1024.0 * 1024.0));
    }

    private void publishModelDownloadStatus(String state, int percent, long received, long total, String message) {
        JSONObject status = new JSONObject();
        try {
            status.put("state", state);
            status.put("percent", percent);
            status.put("received", received);
            status.put("total", total);
            status.put("message", message);
        } catch (JSONException ignored) { }
        try {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putString("download_state", state)
                    .putInt("download_percent", Math.max(0, Math.min(100, percent)))
                    .putLong("download_received", Math.max(0L, received))
                    .putLong("download_total", Math.max(0L, total))
                    .putString("download_message", message == null ? "" : message)
                    .apply();
            ModelDownloadService.updateProgress(this, percent, received, total, message);
        } catch (RuntimeException ignored) {
            // UI/notification/persistence failures must never interrupt the download.
        }
        postWebViewJavascript("window.onNexusModelDownloadStatus && window.onNexusModelDownloadStatus(" + status.toString() + ")");
    }

    private JSONObject workspaceStatus(String state, String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("state", state);
            result.put("message", message);
        } catch (JSONException ignored) { }
        return result;
    }

    private void publishWorkspaceStatus(JSONObject status) {
        postWebViewJavascript("window.onNexusWorkspaceStatus && window.onNexusWorkspaceStatus(" + status.toString() + ")");
    }


    private static final class WorkspaceUpdate {
        final Uri uri;
        final String path;
        final byte[] before;
        final byte[] after;
        final boolean created;
        final String parentPath;
        WorkspaceUpdate(Uri uri, String path, byte[] before, byte[] after) {
            this(uri, path, before, after, false, "");
        }
        WorkspaceUpdate(Uri uri, String path, byte[] before, byte[] after, boolean created) {
            this(uri, path, before, after, created, "");
        }
        WorkspaceUpdate(Uri uri, String path, byte[] before, byte[] after, boolean created, String parentPath) {
            this.uri = uri; this.path = path; this.before = before; this.after = after;
            this.created = created; this.parentPath = parentPath == null ? "" : parentPath;
        }
    }

    private static final class WorkspaceDirectoryCreation {
        final Uri uri;
        final String path;
        WorkspaceDirectoryCreation(Uri uri, String path) { this.uri = uri; this.path = path; }
    }

    private JSONObject workspaceApplyResult(boolean ok, String message, int applied, boolean rollbackComplete) {
        JSONObject result = new JSONObject();
        try {
            result.put("ok", ok); result.put("message", message);
            result.put("applied", applied); result.put("rollbackComplete", rollbackComplete);
        } catch (JSONException ignored) { }
        return result;
    }

    private void publishWorkspaceApply(JSONObject result) {
        postWebViewJavascript("window.onNexusWorkspaceApply && window.onNexusWorkspaceApply(" + result.toString() + ")");
    }

    private JSONObject applyWorkspaceUpdatesInternal(String payload) throws Exception {
        String stored = getSharedPreferences(WORKSPACE_PREFS, MODE_PRIVATE).getString("uri", "");
        if (stored.isEmpty()) throw new SecurityException("Сначала выбери рабочую папку");
        JSONObject request = new JSONObject(payload);
        org.json.JSONArray operations = request.optJSONArray("operations");
        if (operations == null || operations.length() < 1 || operations.length() > 20)
            throw new IllegalArgumentException("Разрешено от 1 до 20 изменений за один раз");
        Uri treeUri = Uri.parse(stored);
        ArrayList<WorkspaceUpdate> prepared = new ArrayList<>();
        Set<String> paths = new HashSet<>();
        for (int i = 0; i < operations.length(); i++) {
            JSONObject op = operations.getJSONObject(i);
            String type = op.optString("type", "");
            if (!"update".equals(type) && !"create".equals(type))
                throw new SecurityException("Удаление файлов пока запрещено");
            String path = op.optString("path", "");
            String content = op.optString("content", null);
            String expectedHash = op.optString("expectedSha256", "");
            if (!isSafeWorkspaceUpdatePath(path) || !paths.add(path))
                throw new SecurityException("Недопустимый или повторяющийся путь: " + path);
            if (content == null || content.length() > 20000 || content.indexOf(0) >= 0)
                throw new IllegalArgumentException("Содержимое файла превышает лимит или содержит NUL");
            if ("create".equals(type)) {
                if (!expectedHash.isEmpty()) throw new SecurityException("Для нового файла контрольная сумма не допускается");
                if (findWorkspaceFileUri(treeUri, path) != null
                        || findWorkspaceDirectoryUri(treeUri, path) != null)
                    throw new IllegalStateException("Файл или папка уже существуют, перезапись запрещена: " + path);
                int slash = path.lastIndexOf('/');
                String parentPath = slash < 0 ? "" : path.substring(0, slash);
                String name = slash < 0 ? path : path.substring(slash + 1);
                Uri parentUri = findWorkspaceDirectoryUri(treeUri, parentPath);
                prepared.add(new WorkspaceUpdate(parentUri, path, new byte[0],
                        content.getBytes(StandardCharsets.UTF_8), true, parentPath));
                continue;
            }
            if (!expectedHash.matches("(?i)[0-9a-f]{64}"))
                throw new SecurityException("Отсутствует контрольная сумма исходного файла");
            Uri fileUri = findWorkspaceFileUri(treeUri, path);
            if (fileUri == null) throw new IllegalStateException("Файл не найден: " + path);
            byte[] before;
            try (InputStream input = getContentResolver().openInputStream(fileUri)) {
                if (input == null) throw new IllegalStateException("Не удалось открыть: " + path);
                before = readBounded(input, WORKSPACE_MAX_FILE_BYTES);
            }
            if (before.length > WORKSPACE_MAX_FILE_BYTES)
                throw new IllegalArgumentException("Файл слишком большой: " + path);
            if (!sha256(before).equalsIgnoreCase(expectedHash))
                throw new IllegalStateException("Файл изменился после просмотра diff. Просканируй проект заново: " + path);
            byte[] after = content.getBytes(StandardCharsets.UTF_8);
            prepared.add(new WorkspaceUpdate(fileUri, path, before, after));
        }

        ArrayList<WorkspaceUpdate> applied = new ArrayList<>();
        ArrayList<WorkspaceDirectoryCreation> createdDirectories = new ArrayList<>();
        try {
            for (WorkspaceUpdate update : prepared) {
                if (update.created) {
                    String name = update.path.substring(update.path.lastIndexOf('/') + 1);
                    Uri parentUri = update.uri != null ? update.uri
                            : ensureWorkspaceDirectoryUri(treeUri, update.parentPath, createdDirectories);
                    if (parentUri == null) throw new IllegalStateException("Не удалось подготовить папку: " + update.parentPath);
                    Uri createdUri = DocumentsContract.createDocument(getContentResolver(), parentUri,
                            mimeTypeForWorkspaceFile(name), name);
                    if (createdUri == null) throw new IllegalStateException("Не удалось создать файл: " + update.path);
                    WorkspaceUpdate created = new WorkspaceUpdate(createdUri, update.path, update.before, update.after, true);
                    applied.add(created);
                    String actualName = readWorkspaceDocumentName(createdUri);
                    if (!name.equals(actualName))
                        throw new IllegalStateException("Хранилище изменило имя нового файла: ожидалось "
                                + name + ", получено " + actualName);
                    try (java.io.OutputStream output = getContentResolver().openOutputStream(createdUri, "w")) {
                        if (output == null) throw new IllegalStateException("Нет доступа на запись: " + update.path);
                        output.write(update.after); output.flush();
                    }
                } else {
                    byte[] current;
                    try (InputStream input = getContentResolver().openInputStream(update.uri)) {
                        if (input == null) throw new IllegalStateException("Не удалось повторно проверить: " + update.path);
                        current = readBounded(input, WORKSPACE_MAX_FILE_BYTES);
                    }
                    if (!sha256(current).equals(sha256(update.before)))
                        throw new IllegalStateException("Файл был изменён параллельно: " + update.path);
                    applied.add(update);
                    try (java.io.OutputStream output = getContentResolver().openOutputStream(update.uri, "wt")) {
                        if (output == null) throw new IllegalStateException("Нет доступа на запись: " + update.path);
                        output.write(update.after); output.flush();
                    }
                }
            }
        } catch (Exception failure) {
            boolean rollbackComplete = true;
            for (int i = applied.size() - 1; i >= 0; i--) {
                WorkspaceUpdate update = applied.get(i);
                try {
                    if (update.created) {
                        if (!DocumentsContract.deleteDocument(getContentResolver(), update.uri))
                            throw new IllegalStateException("created file could not be removed");
                    } else {
                        try (java.io.OutputStream output = getContentResolver().openOutputStream(update.uri, "wt")) {
                            if (output == null) throw new IllegalStateException("rollback stream unavailable");
                            output.write(update.before); output.flush();
                        }
                    }
                } catch (Exception rollbackError) { rollbackComplete = false; }
            }
            for (int i = createdDirectories.size() - 1; i >= 0; i--) {
                WorkspaceDirectoryCreation directory = createdDirectories.get(i);
                try {
                    if (!isWorkspaceDirectoryEmpty(treeUri, directory.uri)
                            || !DocumentsContract.deleteDocument(getContentResolver(), directory.uri))
                        throw new IllegalStateException("created directory is no longer empty");
                } catch (Exception rollbackError) { rollbackComplete = false; }
            }
            throw new IllegalStateException(failure.getMessage()
                    + (rollbackComplete ? " (предыдущие изменения восстановлены)" : " (ОШИБКА ОТКАТА: проверь файлы вручную)"));
        }
        return workspaceApplyResult(true, "Изменения записаны. Просканируй проект повторно перед тестированием.",
                applied.size(), true);
    }

    private boolean isSafeWorkspaceUpdatePath(String path) {
        if (path == null || path.isEmpty() || path.length() > 240 || path.startsWith("/")
                || path.indexOf('\\') >= 0 || path.indexOf(':') >= 0
                || containsControlCharacter(path)
                || path.matches("(?i).*(^|/)(\\.env(?:\\..*)?|id_rsa|id_ed25519|credentials(?:\\.json)?|secrets?\\.json)(/|$).*"))
            return false;
        String[] parts = path.split("/", -1);
        if (parts.length > 32) return false;
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i];
            if (part.isEmpty() || part.equals(".") || part.equals("..") || part.startsWith(".")) return false;
            if (i < parts.length - 1 && isIgnoredDirectory(part.toLowerCase(Locale.ROOT))) return false;
        }
        return isAllowedWorkspaceFile(parts[parts.length - 1]);
    }

    private boolean containsControlCharacter(String value) {
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch < 0x20 || ch == 0x7f) return true;
        }
        return false;
    }

    private String mimeTypeForWorkspaceFile(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".xml")) return "application/xml";
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".ts") || lower.endsWith(".txt")
                || lower.endsWith(".md") || lower.endsWith(".java") || lower.endsWith(".kt")
                || lower.endsWith(".py") || lower.endsWith(".yml") || lower.endsWith(".yaml")
                || lower.endsWith(".gradle") || lower.endsWith(".kts") || lower.endsWith(".cmake")
                || lower.endsWith(".properties") || lower.endsWith(".sh") || lower.endsWith(".sql")
                || lower.endsWith(".toml") || lower.endsWith(".c") || lower.endsWith(".h")
                || lower.endsWith(".cc") || lower.endsWith(".cpp") || lower.endsWith(".hpp")
                || lower.endsWith(".swift") || lower.endsWith(".dart") || lower.endsWith(".go")
                || lower.endsWith(".rs") || lower.endsWith(".scss") || lower.endsWith(".vue")
                || lower.endsWith(".svelte"))
            return "text/plain";
        return "application/octet-stream";
    }

    private String readWorkspaceDocumentName(Uri documentUri) throws Exception {
        try (Cursor cursor = getContentResolver().query(documentUri,
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) return null;
            int column = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            return column >= 0 ? cursor.getString(column) : null;
        }
    }

    private Uri ensureWorkspaceDirectoryUri(Uri treeUri, String relativePath,
                                             ArrayList<WorkspaceDirectoryCreation> created) throws Exception {
        Uri currentUri = DocumentsContract.buildDocumentUriUsingTree(
                treeUri, DocumentsContract.getTreeDocumentId(treeUri));
        String currentPath = "";
        if (relativePath == null || relativePath.isEmpty()) return currentUri;
        for (String part : relativePath.split("/")) {
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
                    treeUri, DocumentsContract.getDocumentId(currentUri));
            String foundId = null;
            boolean conflictingFile = false;
            try (Cursor cursor = getContentResolver().query(children,
                    new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                            DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
                if (cursor == null) throw new IllegalStateException("Не удалось прочитать содержимое папки " + currentPath);
                while (cursor.moveToNext()) {
                    if (part.equals(cursor.getString(1))) {
                        if (DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2)))
                            foundId = cursor.getString(0);
                        else conflictingFile = true;
                        break;
                    }
                }
            }
            if (conflictingFile) throw new IllegalStateException("На месте папки уже существует файл: " + part);
            if (foundId != null) {
                currentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, foundId);
            } else {
                Uri directoryUri = DocumentsContract.createDocument(getContentResolver(), currentUri,
                        DocumentsContract.Document.MIME_TYPE_DIR, part);
                if (directoryUri == null) throw new IllegalStateException("Не удалось создать папку: " + part);
                String actualName = readWorkspaceDocumentName(directoryUri);
                if (!part.equals(actualName)) {
                    try { DocumentsContract.deleteDocument(getContentResolver(), directoryUri); }
                    catch (Exception ignored) { }
                    throw new IllegalStateException("Хранилище изменило имя папки: " + part);
                }
                currentUri = directoryUri;
                created.add(new WorkspaceDirectoryCreation(directoryUri,
                        currentPath.isEmpty() ? part : currentPath + "/" + part));
            }
            currentPath = currentPath.isEmpty() ? part : currentPath + "/" + part;
        }
        return currentUri;
    }

    private boolean isWorkspaceDirectoryEmpty(Uri treeUri, Uri directoryUri) throws Exception {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
                treeUri, DocumentsContract.getDocumentId(directoryUri));
        try (Cursor cursor = getContentResolver().query(children,
                new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID}, null, null, null)) {
            if (cursor == null) return false;
            return !cursor.moveToFirst();
        }
    }

    private Uri findWorkspaceDirectoryUri(Uri treeUri, String relativePath) throws Exception {
        String parentId = DocumentsContract.getTreeDocumentId(treeUri);
        if (relativePath == null || relativePath.isEmpty())
            return DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
        for (String part : relativePath.split("/")) {
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId);
            String found = null;
            try (Cursor cursor = getContentResolver().query(children,
                    new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                            DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
                if (cursor == null) return null;
                while (cursor.moveToNext()) {
                    if (part.equals(cursor.getString(1))
                            && DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2))) {
                        found = cursor.getString(0); break;
                    }
                }
            }
            if (found == null) return null;
            parentId = found;
        }
        return DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
    }

    private Uri findWorkspaceFileUri(Uri treeUri, String relativePath) throws Exception {
        String[] parts = relativePath.split("/");
        String parentId = DocumentsContract.getTreeDocumentId(treeUri);
        for (int i = 0; i < parts.length; i++) {
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId);
            String foundId = null, foundMime = null;
            String[] projection = new String[] {
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
            };
            try (Cursor cursor = getContentResolver().query(childrenUri, projection, null, null, null)) {
                if (cursor == null) return null;
                int idColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
                int nameColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
                int mimeColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
                while (cursor.moveToNext()) {
                    if (parts[i].equals(cursor.getString(nameColumn))) {
                        foundId = cursor.getString(idColumn); foundMime = cursor.getString(mimeColumn); break;
                    }
                }
            }
            if (foundId == null) return null;
            boolean directory = DocumentsContract.Document.MIME_TYPE_DIR.equals(foundMime);
            if (i < parts.length - 1 && !directory) return null;
            if (i == parts.length - 1 && directory) return null;
            parentId = foundId;
        }
        return DocumentsContract.buildDocumentUriUsingTree(treeUri, parentId);
    }

    private JSONObject workspaceScanError(String message) {
        JSONObject result = new JSONObject();
        try { result.put("ok", false); result.put("message", message); }
        catch (JSONException ignored) { }
        return result;
    }

    private void publishWorkspaceScan(JSONObject result) {
        postWebViewJavascript("window.onNexusWorkspaceScan && window.onNexusWorkspaceScan(" + result.toString() + ")");
    }

    private JSONObject scanWorkspaceFiles() throws Exception {
        String stored = getSharedPreferences(WORKSPACE_PREFS, MODE_PRIVATE).getString("uri", "");
        if (stored.isEmpty()) return workspaceScanError("Сначала выбери папку проекта");
        Uri treeUri = Uri.parse(stored);
        String rootId = DocumentsContract.getTreeDocumentId(treeUri);
        Uri rootUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootId);
        org.json.JSONArray files = new org.json.JSONArray();
        int[] totalBytes = new int[]{0};
        int[] scanned = new int[]{0};
        int[] skipped = new int[]{0};
        Set<String> visited = new HashSet<>();
        scanWorkspaceDirectory(treeUri, rootUri, "", 0, files, totalBytes, scanned, skipped, visited);
        JSONObject result = new JSONObject();
        result.put("ok", true);
        result.put("message", "Анализ завершён. Файлы только прочитаны, изменения не выполнялись.");
        result.put("files", files);
        result.put("fileCount", files.length());
        result.put("scanned", scanned[0]);
        result.put("skipped", skipped[0]);
        result.put("totalBytes", totalBytes[0]);
        result.put("limits", "depth=5; files=200; file=128KiB; total=2MiB");
        return result;
    }

    private void scanWorkspaceDirectory(Uri treeUri, Uri directoryUri, String parentPath, int depth,
            org.json.JSONArray files, int[] totalBytes, int[] scanned, int[] skipped,
            Set<String> visited) throws Exception {
        if (depth > WORKSPACE_MAX_DEPTH || files.length() >= WORKSPACE_MAX_FILES
                || totalBytes[0] >= WORKSPACE_MAX_TOTAL_BYTES) return;
        String directoryId = DocumentsContract.getDocumentId(directoryUri);
        if (!visited.add(directoryId)) return;
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, directoryId);
        String[] projection = new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE
        };
        try (Cursor cursor = getContentResolver().query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return;
            int idColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
            int sizeColumn = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_SIZE);
            while (cursor.moveToNext() && files.length() < WORKSPACE_MAX_FILES
                    && totalBytes[0] < WORKSPACE_MAX_TOTAL_BYTES) {
                String documentId = cursor.getString(idColumn);
                String name = cursor.getString(nameColumn);
                String mime = cursor.getString(mimeColumn);
                if (name == null || name.isEmpty() || documentId == null) { skipped[0]++; continue; }
                if (name.equals(".") || name.equals("..") || (name.startsWith(".") && !isAllowedDotFile(name))) {
                    skipped[0]++; continue;
                }
                String lower = name.toLowerCase(Locale.ROOT);
                Uri childUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, documentId);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    if (isIgnoredDirectory(lower)) { skipped[0]++; continue; }
                    if (depth < WORKSPACE_MAX_DEPTH) {
                        scanWorkspaceDirectory(treeUri, childUri,
                                parentPath.isEmpty() ? name : parentPath + "/" + name,
                                depth + 1, files, totalBytes, scanned, skipped, visited);
                    } else skipped[0]++;
                    continue;
                }
                if (!isAllowedWorkspaceFile(name)) { skipped[0]++; continue; }
                long reportedSize = sizeColumn >= 0 && !cursor.isNull(sizeColumn) ? cursor.getLong(sizeColumn) : -1;
                if (reportedSize > WORKSPACE_MAX_FILE_BYTES
                        || reportedSize > WORKSPACE_MAX_TOTAL_BYTES - totalBytes[0]) {
                    skipped[0]++; continue;
                }
                byte[] bytes;
                try (InputStream input = getContentResolver().openInputStream(childUri)) {
                    if (input == null) { skipped[0]++; continue; }
                    bytes = readBounded(input, Math.min(WORKSPACE_MAX_FILE_BYTES,
                            WORKSPACE_MAX_TOTAL_BYTES - totalBytes[0]));
                } catch (Exception unreadable) { skipped[0]++; continue; }
                if (bytes.length == 0 || bytes.length > WORKSPACE_MAX_FILE_BYTES
                        || bytes.length > WORKSPACE_MAX_TOTAL_BYTES - totalBytes[0]) {
                    skipped[0]++; continue;
                }
                String content;
                try {
                    content = StandardCharsets.UTF_8.newDecoder()
                            .onMalformedInput(CodingErrorAction.REPORT)
                            .onUnmappableCharacter(CodingErrorAction.REPORT)
                            .decode(ByteBuffer.wrap(bytes)).toString();
                } catch (CharacterCodingException invalidText) { skipped[0]++; continue; }
                if (content.indexOf(0) >= 0) { skipped[0]++; continue; }
                String relativePath = parentPath.isEmpty() ? name : parentPath + "/" + name;
                JSONObject item = new JSONObject();
                item.put("path", relativePath);
                item.put("size", bytes.length);
                item.put("sha256", sha256(bytes));
                item.put("content", content);
                files.put(item);
                totalBytes[0] += bytes.length;
                scanned[0]++;
            }
        }
    }

    private byte[] readBounded(InputStream input, int maximum) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream(Math.min(maximum, 8192));
        byte[] buffer = new byte[8192];
        int remaining = maximum + 1;
        while (remaining > 0) {
            int count = input.read(buffer, 0, Math.min(buffer.length, remaining));
            if (count < 0) break;
            output.write(buffer, 0, count);
            remaining -= count;
        }
        return output.toByteArray();
    }

    private String sha256(byte[] bytes) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder hex = new StringBuilder(digest.length * 2);
        for (byte value : digest) hex.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        return hex.toString();
    }

    private String sha256File(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[1024 * 1024];
            int count;
            while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
        }
        StringBuilder hex = new StringBuilder(64);
        for (byte value : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        return hex.toString();
    }

    private boolean isIgnoredDirectory(String name) {
        return name.equals(".git") || name.equals("node_modules") || name.equals("build")
                || name.equals(".gradle") || name.equals(".idea") || name.equals(".expo")
                || name.equals("dist") || name.equals("vendor") || name.equals("target")
                || name.equals(".next") || name.equals("Pods");
    }

    private boolean isAllowedDotFile(String name) {
        return name.equals(".gitignore") || name.equals(".editorconfig") || name.equals(".npmrc")
                || name.equals(".nvmrc") || name.equals(".env.example");
    }

    private boolean isAllowedWorkspaceFile(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        int dot = lower.lastIndexOf('.');
        if (dot >= 0) {
            String extension = lower.substring(dot);
            return extension.equals(".java") || extension.equals(".kt") || extension.equals(".kts")
                    || extension.equals(".js") || extension.equals(".mjs") || extension.equals(".cjs")
                    || extension.equals(".ts") || extension.equals(".tsx") || extension.equals(".jsx")
                    || extension.equals(".html") || extension.equals(".css") || extension.equals(".scss")
                    || extension.equals(".json") || extension.equals(".xml") || extension.equals(".gradle")
                    || extension.equals(".md") || extension.equals(".txt") || extension.equals(".py")
                    || extension.equals(".c") || extension.equals(".h") || extension.equals(".cc")
                    || extension.equals(".cpp") || extension.equals(".hpp") || extension.equals(".cmake")
                    || extension.equals(".yml") || extension.equals(".yaml") || extension.equals(".toml")
                    || extension.equals(".properties") || extension.equals(".sh") || extension.equals(".sql")
                    || extension.equals(".swift") || extension.equals(".dart") || extension.equals(".go")
                    || extension.equals(".rs") || extension.equals(".vue") || extension.equals(".svelte");
        }
        return lower.equals("readme") || lower.equals("makefile") || lower.equals("dockerfile")
                || lower.equals("cmakelists.txt") || lower.equals("license");
    }

    private void handleWorkspaceResult(int resultCode, Intent data) {
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            publishWorkspaceStatus(workspaceStatus("missing", "Выбор папки отменён"));
            return;
        }
        Uri uri = data.getData();
        if (!"content".equalsIgnoreCase(uri.getScheme())) {
            publishWorkspaceStatus(workspaceStatus("error", "Поддерживаются только папки системного хранилища Android"));
            return;
        }
        int flags = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            getContentResolver().takePersistableUriPermission(uri, flags);
            String name = uri.getLastPathSegment();
            if (name == null || name.isEmpty()) name = "Рабочая папка";
            getSharedPreferences(WORKSPACE_PREFS, MODE_PRIVATE).edit()
                    .putString("uri", uri.toString()).putString("name", name).putInt("permissionFlags", flags).apply();
            JSONObject status = workspaceStatus("selected", "Папка подключена. Чтение файлов ещё не запускалось.");
            status.put("name", name);
            publishWorkspaceStatus(status);
        } catch (Exception error) {
            publishWorkspaceStatus(workspaceStatus("error", "Не удалось сохранить доступ к папке: " + error.getClass().getSimpleName()));
        }
    }

    private String inferenceError(String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("ok", false);
            result.put("message", message);
        } catch (JSONException ignored) { }
        return result.toString();
    }

    private int chooseAutoContextSize() {
        android.app.ActivityManager manager = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        android.app.ActivityManager.MemoryInfo memory = new android.app.ActivityManager.MemoryInfo();
        manager.getMemoryInfo(memory);
        long available = memory.availMem;
        long gib = 1024L * 1024L * 1024L;
        if (memory.lowMemory || available < 1536L * 1024L * 1024L) return 1024;
        if (available < 2560L * 1024L * 1024L) return 2048;
        if (available < 4608L * 1024L * 1024L) return 3072;
        return 4096;
    }

    private int chooseAutoOutputTokens(String prompt) {
        android.app.ActivityManager manager = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        android.app.ActivityManager.MemoryInfo memory = new android.app.ActivityManager.MemoryInfo();
        manager.getMemoryInfo(memory);
        String task = prompt == null ? "" : prompt.toLowerCase(Locale.ROOT);
        int budget = task.matches("(?s).*(коротк|brief|summary|суммир|перечисли|только ответ).*") ? 192
                : task.matches("(?s).*(анализ|архитектур|проект|подроб|реализ|код|файл|ошибк|исправ).*") ? 768 : 384;
        if (memory.lowMemory || memory.availMem < 2L * 1024L * 1024L * 1024L) budget = Math.min(budget, 192);
        else if (memory.availMem < 3584L * 1024L * 1024L) budget = Math.min(budget, 384);
        int promptBytes = prompt == null ? 0 : prompt.getBytes(StandardCharsets.UTF_8).length;
        if (promptBytes > 9000) budget = (int) (budget * 0.65);
        else if (promptBytes > 5000) budget = (int) (budget * 0.8);
        return Math.max(96, Math.min(1024, budget));
    }

    private String loadNativeModel(ParcelFileDescriptor descriptor) throws Exception {
        visionReadyInMemory = false;
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String mmprojPath = prefs.getString("mmproj_path", "");
        File mmprojFile = mmprojPath.isEmpty() ? null : new File(mmprojPath);
        if (mmprojFile == null || !mmprojFile.isFile()) mmprojPath = "";
        publishInferenceProgress("loading", "Загружаю GGUF в память; точный процент llama.cpp не предоставляет");
        String result = nativeLoadModel(descriptor.getFd(), getApplicationInfo().nativeLibraryDir, chooseAutoContextSize(), mmprojPath);
        JSONObject loadStatus = new JSONObject(result);
        visionReadyInMemory = loadStatus.optBoolean("ok", false) && loadStatus.optBoolean("visionReady", false);
        prefs.edit().putBoolean("vision_ready", visionReadyInMemory)
                .putString("vision_message", loadStatus.optString("visionMessage", "Vision-модуль не активирован")).apply();
        return result;
    }

    private boolean enqueueInference(Runnable task) {
        try {
            inferenceExecutor.execute(task);
            return true;
        } catch (java.util.concurrent.RejectedExecutionException error) {
            return false;
        }
    }

    private void postWebViewJavascript(String javascript) {
        WebView target = webView;
        if (target == null) return;
        target.post(() -> {
            if (webView != target) return;
            try {
                target.evaluateJavascript(javascript, null);
            } catch (IllegalStateException ignored) {
                // The WebView may be tearing down while a background task completes.
            }
        });
    }

    private void publishInferenceProgress(String state, String message) {
        JSONObject progress = new JSONObject();
        try {
            progress.put("state", state);
            progress.put("title", "loading".equals(state) ? "Загрузка модели в память" : "Генерация ответа");
            progress.put("message", message);
        } catch (JSONException ignored) { }
        postWebViewJavascript("window.onNexusInferenceProgress && window.onNexusInferenceProgress(" + progress.toString() + ")");
    }

    private void publishInferenceStatus(String result) {
        postWebViewJavascript("window.onNexusInferenceStatus && window.onNexusInferenceStatus(" + result + ")");
    }

    private void publishGeneratedChunk(String chunk) {
        postWebViewJavascript("window.onNexusGenerationChunk && window.onNexusGenerationChunk(" + JSONObject.quote(chunk) + ")");
    }

    private void publishGenerated(String result) {
        postWebViewJavascript("window.onNexusGenerated && window.onNexusGenerated(" + JSONObject.quote(result) + ")");
    }

    private void publishVisionResult(String result) {
        postWebViewJavascript("window.onNexusVisionResult && window.onNexusVisionResult(" + result + ")");
    }

    private JSONObject inspectNativeModel(Uri uri) {
        JSONObject result = new JSONObject();
        try {
            result.put("available", nativeLoaded);
            result.put("runtime", nativeLoaded ? "llama.cpp" : "unavailable");
            if (!nativeLoaded) {
                result.put("message", "Нативный мост не загружен");
                return result;
            }
            try (ParcelFileDescriptor descriptor = getContentResolver().openFileDescriptor(uri, "r")) {
                if (descriptor == null) {
                    result.put("available", false);
                    result.put("message", "Не удалось открыть файловый дескриптор");
                    return result;
                }
                String nativeResult = nativeInspectModel(descriptor.getFd());
                JSONObject details = new JSONObject(nativeResult);
                for (java.util.Iterator<String> keys = details.keys(); keys.hasNext();) {
                    String key = keys.next();
                    result.put(key, details.get(key));
                }
            }
        } catch (Exception error) {
            try {
                result.put("available", false);
                result.put("message", "Нативная проверка: " + error.getClass().getSimpleName());
            } catch (JSONException ignored) { }
        }
        return result;
    }

    private void handleModelResult(int resultCode, Intent data) {
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            publishModelStatus(modelStatus("missing", "Выбор модели отменён"));
            return;
        }
        Uri uri = data.getData();
        if (!"content".equalsIgnoreCase(uri.getScheme())) {
            publishModelStatus(modelStatus("error", "Поддерживаются только документы из системного хранилища Android"));
            return;
        }
        try {
            int flags = data.getFlags();
            if ((flags & Intent.FLAG_GRANT_READ_URI_PERMISSION) == 0
                    || (flags & Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) == 0) {
                publishModelStatus(modelStatus("error", "Провайдер не выдал постоянное разрешение на чтение модели"));
                return;
            }
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            String name = queryDisplayName(uri);
            if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".gguf")) {
                publishModelStatus(modelStatus("error", "Выбери файл с расширением .gguf"));
                return;
            }
            long size = querySize(uri);
            if (size >= 0 && size < 24) {
                publishModelStatus(modelStatus("error", "Файл слишком мал для корректной модели GGUF"));
                return;
            }
            byte[] header = new byte[8];
            try (InputStream raw = getContentResolver().openInputStream(uri)) {
                if (raw == null) {
                    publishModelStatus(modelStatus("error", "Не удалось открыть файл GGUF"));
                    return;
                }
                try (DataInputStream input = new DataInputStream(raw)) {
                    try {
                        input.readFully(header);
                    } catch (java.io.EOFException truncated) {
                        publishModelStatus(modelStatus("error", "Заголовок GGUF неполный"));
                        return;
                    }
                }
            }
            if (header[0] != 'G' || header[1] != 'G' || header[2] != 'U' || header[3] != 'F') {
                publishModelStatus(modelStatus("error", "Файл не прошёл проверку сигнатуры GGUF"));
                return;
            }
            long formatVersion = ((long) header[4] & 0xff)
                    | (((long) header[5] & 0xff) << 8)
                    | (((long) header[6] & 0xff) << 16)
                    | (((long) header[7] & 0xff) << 24);
            if (formatVersion < 2 || formatVersion > 3) {
                publishModelStatus(modelStatus("error", "Неподдерживаемая версия GGUF: " + formatVersion));
                return;
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putString("uri", uri.toString())
                    .putString("path", "")
                    .putString("name", name)
                    .putLong("size", size)
                    .apply();
            JSONObject nativeInfo = inspectNativeModel(uri);
            if (nativeLoaded && !nativeInfo.optBoolean("seekable", false)) {
                publishModelStatus(modelStatus("error", "Файл модели недоступен для нативного чтения: " + nativeInfo.optString("message", "неподдерживаемый источник")));
                return;
            }
            JSONObject status = modelStatus("selected", "GGUF v" + formatVersion + ": заголовок проверен; llama.cpp пока не подключён");
            status.put("name", name);
            status.put("size", size);
            status.put("uri", uri.toString());
            status.put("inference", false);
            status.put("nativeBridge", nativeLoaded);
            status.put("nativeInspection", nativeInfo);
            publishModelStatus(status);
        } catch (Exception error) {
            publishModelStatus(modelStatus("error", "Ошибка доступа к модели: " + error.getClass().getSimpleName()));
        }
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (index >= 0) return cursor.getString(index);
            }
        } catch (Exception ignored) { }
        return null;
    }

    private long querySize(Uri uri) {
        try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (index >= 0 && !cursor.isNull(index)) return cursor.getLong(index);
            }
        } catch (Exception ignored) { }
        return -1;
    }

    private JSONObject modelStatus(String state, String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("state", state);
            result.put("message", message);
            result.put("inference", false);
        } catch (JSONException ignored) { }
        return result;
    }

    private void publishModelStatus(JSONObject status) {
        postWebViewJavascript("window.onNexusModelStatus && window.onNexusModelStatus(" + status.toString() + ")");
    }

    private JSONObject mmprojStatus(String state, String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("state", state);
            result.put("message", message);
            result.put("inferenceReady", false);
        } catch (JSONException ignored) { }
        return result;
    }

    private void publishMmprojStatus(JSONObject status) {
        postWebViewJavascript("window.onNexusMmprojStatus && window.onNexusMmprojStatus(" + status.toString() + ")");
    }

    private void handleMmprojResult(int resultCode, Intent data) {
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            publishMmprojStatus(mmprojStatus("missing", "Выбор mmproj отменён"));
            return;
        }
        Uri uri = data.getData();
        File temporary = null;
        try {
            if (!"content".equalsIgnoreCase(uri.getScheme()))
                throw new IllegalArgumentException("Поддерживаются только документы Android");
            String name = queryDisplayName(uri);
            if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".gguf"))
                throw new IllegalArgumentException("Выбери projector-файл с расширением .gguf");
            long declaredSize = querySize(uri);
            if (declaredSize > MAX_MMPROJ_BYTES)
                throw new IllegalArgumentException("mmproj превышает лимит 2 ГБ");
            StatFs storage = new StatFs(getFilesDir().getAbsolutePath());
            if (declaredSize > 0 && storage.getAvailableBytes() < declaredSize + 64L * 1024L * 1024L)
                throw new IllegalStateException("Недостаточно свободного места для копии mmproj");
            File directory = new File(getFilesDir(), "models");
            if (!directory.exists() && !directory.mkdirs())
                throw new IllegalStateException("Не удалось создать каталог моделей");
            temporary = new File(directory, "vision-mmproj.gguf.part");
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long total = 0;
            byte[] header = new byte[8];
            int headerCount = 0;
            try (InputStream input = getContentResolver().openInputStream(uri);
                 FileOutputStream output = new FileOutputStream(temporary, false)) {
                if (input == null) throw new IllegalStateException("Не удалось открыть mmproj");
                byte[] buffer = new byte[256 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_MMPROJ_BYTES)
                        throw new IllegalArgumentException("mmproj превышает лимит 2 ГБ");
                    if (headerCount < header.length) {
                        int copy = Math.min(count, header.length - headerCount);
                        System.arraycopy(buffer, 0, header, headerCount, copy);
                        headerCount += copy;
                    }
                    digest.update(buffer, 0, count);
                    output.write(buffer, 0, count);
                }
                output.flush();
                output.getFD().sync();
            }
            long formatVersion = ((long) header[4] & 0xff)
                    | (((long) header[5] & 0xff) << 8)
                    | (((long) header[6] & 0xff) << 16)
                    | (((long) header[7] & 0xff) << 24);
            if (total < 8 || headerCount != 8 || header[0] != 'G' || header[1] != 'G'
                    || header[2] != 'U' || header[3] != 'F' || formatVersion < 2 || formatVersion > 3)
                throw new IllegalArgumentException("Файл не прошёл проверку сигнатуры/версии GGUF");
            File target = new File(directory, "vision-mmproj.gguf");
            File backup = new File(directory, "vision-mmproj.gguf.bak");
            if (backup.exists() && !backup.delete())
                throw new IllegalStateException("Не удалось очистить резервную копию mmproj");
            boolean backedUp = target.exists();
            if (backedUp && !target.renameTo(backup))
                throw new IllegalStateException("Не удалось сохранить предыдущий mmproj");
            if (!temporary.renameTo(target)) {
                if (backedUp) backup.renameTo(target);
                throw new IllegalStateException("Не удалось сохранить mmproj в памяти приложения");
            }
            if (backedUp) backup.delete();
            StringBuilder hash = new StringBuilder(64);
            for (byte value : digest.digest()) hash.append(String.format(Locale.ROOT, "%02x", value & 0xff));
            visionReadyInMemory = false;
            getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                    .putString("mmproj_path", target.getAbsolutePath())
                    .putString("mmproj_name", name)
                    .putLong("mmproj_size", total)
                    .putString("mmproj_sha256", hash.toString())
                    .putBoolean("vision_ready", false)
                    .putString("vision_message", "mmproj сохранён. Нажми «Загрузить в память», чтобы проверить совместимость с текстовой моделью")
                    .apply();
            JSONObject status = mmprojStatus("selected",
                    "mmproj сохранён. Нажми «Загрузить в память», чтобы проверить совместимость с текстовой моделью");
            status.put("name", name);
            status.put("size", total);
            status.put("sha256", hash.toString());
            publishMmprojStatus(status);
        } catch (Exception error) {
            if (temporary != null && temporary.exists()) temporary.delete();
            publishMmprojStatus(mmprojStatus("error", "Не удалось установить mmproj: " + error.getMessage()));
        }
    }

    private void deleteCameraPhotoIfOwned(String photoPath) {
        if (photoPath == null || photoPath.trim().isEmpty()) return;
        try {
            File photo = new File(photoPath).getAbsoluteFile();
            File canonicalPhoto = photo.getCanonicalFile();
            File pictures = getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES);
            File cache = getCacheDir();
            boolean owned = isDirectChildOf(photo, pictures) || isDirectChildOf(photo, cache);
            boolean canonicalOwned = isDirectChildOf(canonicalPhoto, pictures) || isDirectChildOf(canonicalPhoto, cache);
            if (owned && canonicalOwned && photo.isFile()) photo.delete();
        } catch (java.io.IOException ignored) {
            // Leave an unverified path untouched rather than deleting outside app storage.
        }
    }

    private boolean isDirectChildOf(File candidate, File parent) throws java.io.IOException {
        if (candidate == null || parent == null) return false;
        File canonicalParent = parent.getCanonicalFile();
        File absoluteParent = candidate.getAbsoluteFile().getParentFile();
        return absoluteParent != null && absoluteParent.getCanonicalFile().equals(canonicalParent);
    }

    private byte[] compressCameraPhoto(File photo) throws java.io.IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(photo.getAbsolutePath(), bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw new java.io.IOException("Не удалось определить размер снимка");
        }

        int sampleSize = 1;
        while (Math.max(bounds.outWidth / sampleSize, bounds.outHeight / sampleSize) > 1600) {
            sampleSize *= 2;
        }
        final int maxBytes = 1800 * 1024;
        final int[] qualities = {82, 72, 62, 52};
        final int rotationDegrees = new ExifInterface(photo.getAbsolutePath()).getRotationDegrees();

        for (int attempt = 0; attempt < 6; attempt++) {
            BitmapFactory.Options decode = new BitmapFactory.Options();
            decode.inSampleSize = sampleSize;
            decode.inPreferredConfig = Bitmap.Config.RGB_565;
            Bitmap bitmap = BitmapFactory.decodeFile(photo.getAbsolutePath(), decode);
            if (bitmap == null) {
                throw new java.io.IOException("Не удалось декодировать снимок");
            }
            Bitmap orientedBitmap = bitmap;
            try {
                if (rotationDegrees != 0) {
                    Matrix rotation = new Matrix();
                    rotation.postRotate(rotationDegrees);
                    orientedBitmap = Bitmap.createBitmap(bitmap, 0, 0,
                            bitmap.getWidth(), bitmap.getHeight(), rotation, true);
                }
                for (int quality : qualities) {
                    ByteArrayOutputStream output = new ByteArrayOutputStream();
                    if (!orientedBitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)) {
                        throw new java.io.IOException("Не удалось сжать снимок в JPEG");
                    }
                    byte[] bytes = output.toByteArray();
                    if (bytes.length > 0 && bytes.length <= maxBytes) return bytes;
                }
            } finally {
                if (orientedBitmap != bitmap) orientedBitmap.recycle();
                bitmap.recycle();
            }
            sampleSize *= 2;
        }
        throw new java.io.IOException("Не удалось уменьшить снимок до безопасного размера");
    }

    private void publishCameraResult(String imageData, String error) {
        if (webView == null) return;
        try {
            JSONObject result = new JSONObject();
            result.put("dataUrl", imageData == null ? JSONObject.NULL : imageData);
            result.put("error", error == null ? JSONObject.NULL : error);
            postWebViewJavascript("window.onNexusCameraResult && window.onNexusCameraResult(" + result.toString() + ")");
        } catch (JSONException ignored) { }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == CAMERA_REQUEST) {
            if (resultCode == RESULT_OK && data != null) {
                String photoPath = data.getStringExtra(CameraActivity.EXTRA_IMAGE_PATH);
                try {
                    imageProcessingExecutor.execute(() -> {
                        File photo = null;
                        try {
                            if (photoPath == null) throw new java.io.IOException("Путь к снимку не получен");
                            photo = new File(photoPath);
                            long length = photo.length();
                            if (!photo.isFile() || length <= 0 || length > 20L * 1024L * 1024L) {
                                throw new java.io.IOException("Снимок пустой или превышает лимит 20 МБ");
                            }
                            byte[] jpeg = compressCameraPhoto(photo);
                            String encoded = android.util.Base64.encodeToString(jpeg, android.util.Base64.NO_WRAP);
                            publishCameraResult("data:image/jpeg;base64," + encoded, null);
                        } catch (Exception error) {
                            publishCameraResult(null, "Не удалось прочитать снимок: " + error.getMessage());
                        } finally {
                            if (photo != null && photo.exists()) photo.delete();
                        }
                    });
                } catch (java.util.concurrent.RejectedExecutionException error) {
                    deleteCameraPhotoIfOwned(photoPath);
                    publishCameraResult(null, "Обработка снимка уже остановлена");
                }
            } else {
                publishCameraResult(null, "Съёмка отменена");
            }
            return;
        }
        if (requestCode == MMPROJ_PICKER_REQUEST) {
            try {
                inferenceExecutor.execute(() -> handleMmprojResult(resultCode, data));
            } catch (java.util.concurrent.RejectedExecutionException error) {
                publishMmprojStatus(mmprojStatus("error", "Обработчик моделей уже остановлен. Повтори выбор после перезапуска приложения"));
            }
            return;
        }
        if (requestCode == WORKSPACE_PICKER_REQUEST) {
            handleWorkspaceResult(resultCode, data);
            return;
        }
        if (requestCode == MODEL_PICKER_REQUEST) {
            handleModelResult(resultCode, data);
            return;
        }
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (filePathCallback != null) {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        // A foreground download must keep its executor alive when the WebView Activity is recreated.
        if (!modelDownloadInProgress) inferenceExecutor.shutdownNow();
        imageProcessingExecutor.shutdownNow();
        visionReadyInMemory = false;
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        // Native inference may still be unwinding after shutdownNow(). Never wait for
        // the JNI mutex on Android's main thread while releasing the model.
        if (nativeLoaded && !modelDownloadInProgress) {
            Thread releaseThread = new Thread(() -> {
                try {
                    nativeReleaseModel();
                } catch (RuntimeException | UnsatisfiedLinkError ignored) {
                    // Activity teardown must not crash if the native runtime is unavailable.
                }
            }, "NexusNativeRelease");
            releaseThread.setDaemon(true);
            releaseThread.start();
        }
        super.onDestroy();
    }
}
