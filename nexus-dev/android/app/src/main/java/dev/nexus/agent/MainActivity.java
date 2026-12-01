package dev.nexus.agent;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.DataInputStream;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 2404;
    private static final int MODEL_PICKER_REQUEST = 2405;
    private static final int WORKSPACE_PICKER_REQUEST = 2406;
    private static final String WORKSPACE_PREFS = "nexus_workspace";
    private static final String PREFS = "nexus_model";
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static boolean nativeLoaded;
    static {
        try {
            System.loadLibrary("nexus_native");
            nativeLoaded = true;
        } catch (UnsatisfiedLinkError error) {
            nativeLoaded = false;
        }
    }
    private static native String nativeInspectModel(int fileDescriptor);
    private static native String nativeLoadModel(int fileDescriptor, String nativeLibraryDir, int contextSize);
    private static native String nativeGenerate(String prompt, int maxTokens);
    private static native void nativeReleaseModel();
    private final ExecutorService inferenceExecutor = Executors.newSingleThreadExecutor();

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
    }

    private final class AndroidBridge {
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
            inferenceExecutor.execute(() -> {
                String uriText = getSharedPreferences(PREFS, MODE_PRIVATE).getString("uri", "");
                if (uriText.isEmpty()) {
                    publishInferenceStatus(inferenceError("Сначала выбери GGUF-модель"));
                    return;
                }
                if (!nativeLoaded) {
                    publishInferenceStatus(inferenceError("Нативный движок не загружен"));
                    return;
                }
                try (ParcelFileDescriptor descriptor = getContentResolver().openFileDescriptor(Uri.parse(uriText), "r")) {
                    if (descriptor == null) throw new IllegalStateException("Файл модели недоступен");
                    String result = nativeLoadModel(descriptor.getFd(), getApplicationInfo().nativeLibraryDir, 2048);
                    publishInferenceStatus(result);
                } catch (Exception error) {
                    publishInferenceStatus(inferenceError("Ошибка загрузки: " + error.getClass().getSimpleName()));
                }
            });
        }

        @JavascriptInterface
        public void generate(String prompt) {
            inferenceExecutor.execute(() -> {
                try {
                    String result = nativeGenerate(prompt, 256);
                    publishGenerated(result);
                } catch (Exception error) {
                    publishGenerated(inferenceError("Ошибка генерации: " + error.getClass().getSimpleName()));
                }
            });
        }

        @JavascriptInterface
        public String getModelStatus() {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            String uri = prefs.getString("uri", "");
            if (uri.isEmpty()) return modelStatus("missing", "Модель GGUF не выбрана").toString();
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

    private JSONObject workspaceStatus(String state, String message) {
        JSONObject result = new JSONObject();
        try {
            result.put("state", state);
            result.put("message", message);
        } catch (JSONException ignored) { }
        return result;
    }

    private void publishWorkspaceStatus(JSONObject status) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.onNexusWorkspaceStatus && window.onNexusWorkspaceStatus(" + status.toString() + ")", null));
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

    private void publishInferenceStatus(String result) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.onNexusInferenceStatus && window.onNexusInferenceStatus(" + result + ")", null));
    }

    private void publishGenerated(String result) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.onNexusGenerated && window.onNexusGenerated(" + JSONObject.quote(result) + ")", null));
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
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.onNexusModelStatus && window.onNexusModelStatus(" + status.toString() + ")", null));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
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
        inferenceExecutor.shutdownNow();
        if (nativeLoaded) nativeReleaseModel();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
