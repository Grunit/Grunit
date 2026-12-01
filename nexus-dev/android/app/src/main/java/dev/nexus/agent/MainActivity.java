package dev.nexus.agent;

import android.app.Activity;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST = 2404;
    private static final int MODEL_PICKER_REQUEST = 2405;
    private static final int WORKSPACE_PICKER_REQUEST = 2406;
    private static final String WORKSPACE_PREFS = "nexus_workspace";
    private static final String PREFS = "nexus_model";
    private static final int WORKSPACE_MAX_DEPTH = 5;
    private static final int WORKSPACE_MAX_FILES = 200;
    private static final int WORKSPACE_MAX_FILE_BYTES = 128 * 1024;
    private static final int WORKSPACE_MAX_TOTAL_BYTES = 2 * 1024 * 1024;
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
        public void scanWorkspace() {
            inferenceExecutor.execute(() -> {
                try { publishWorkspaceScan(scanWorkspaceFiles()); }
                catch (Exception error) { publishWorkspaceScan(workspaceScanError("Не удалось прочитать проект: " + error.getClass().getSimpleName())); }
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
        public void generateProposal(String prompt) {
            inferenceExecutor.execute(() -> {
                try {
                    if (prompt == null || prompt.getBytes(StandardCharsets.UTF_8).length > 10000) {
                        publishGenerated(inferenceError("Запрос предложения превышает 10 КБ"));
                        return;
                    }
                    String result = nativeGenerate(prompt, 512);
                    publishGenerated(result);
                } catch (Exception error) {
                    publishGenerated(inferenceError("Ошибка подготовки изменений: " + error.getClass().getSimpleName()));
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


    private JSONObject workspaceScanError(String message) {
        JSONObject result = new JSONObject();
        try { result.put("ok", false); result.put("message", message); }
        catch (JSONException ignored) { }
        return result;
    }

    private void publishWorkspaceScan(JSONObject result) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.onNexusWorkspaceScan && window.onNexusWorkspaceScan(" + result.toString() + ")", null));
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
