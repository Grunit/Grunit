package dev.nexus.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

public final class ModelDownloadService extends Service {
    private static final String CHANNEL_ID = "nexus_model_download";
    private static final int NOTIFICATION_ID = 2409;
    // Process-wide guard: a recreated Activity must not start a second transfer.
    private static boolean transferActive;

    public static synchronized boolean tryBeginTransfer() {
        if (transferActive) return false;
        transferActive = true;
        return true;
    }

    public static synchronized void finishTransfer() {
        transferActive = false;
    }

    public static synchronized boolean isTransferActive() {
        return transferActive;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Загрузка модели NEXUS DEV",
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Показывает состояние фоновой загрузки GGUF");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(NOTIFICATION_ID, buildNotification(this, 0, 0L, 0L,
                "Подготовка загрузки GGUF…"));
        return START_NOT_STICKY;
    }

    /** Refreshes the persistent notification with the same progress shown in the app UI. */
    public static void updateProgress(android.content.Context context, int percent,
            long received, long total, String message) {
        if (context == null) return;
        try {
            NotificationManager manager = (NotificationManager)
                    context.getSystemService(android.content.Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(NOTIFICATION_ID,
                    buildNotification(context, percent, received, total, message));
        } catch (RuntimeException ignored) {
            // A notification failure must not interrupt the model transfer.
        }
    }

    private static Notification buildNotification(android.content.Context context, int percent,
            long received, long total, String message) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);
        String detail = message == null || message.trim().isEmpty()
                ? "Загрузка GGUF" : message.trim();
        if (detail.length() > 120) detail = detail.substring(0, 117) + "…";
        if (received > 0) {
            detail += " · " + android.text.format.Formatter.formatShortFileSize(context, received);
            if (total > 0) detail += " / " + android.text.format.Formatter.formatShortFileSize(context, total);
        }
        int safePercent = Math.max(0, Math.min(100, percent));
        return builder
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle("NEXUS DEV — загрузка GGUF")
                .setContentText(detail)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setProgress(100, safePercent, total <= 0)
                .build();
    }

    @Override
    public void onDestroy() {
        stopForeground(true);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
