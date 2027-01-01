package com.arbitercoffeeshop.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {
    private static final String ALLOWED_URL_PREFIX = "https://arbitercoffeeshop.com/";
    private static final String UPDATE_DIR_NAME = "updates";
    private static final String UPDATE_FILE_NAME = "arbiter-update.apk";
    private static final String INSTALL_RESULT_ACTION_SUFFIX = ".APK_INSTALL_RESULT";
    private static final long PROGRESS_THROTTLE_MS = 150L;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private BroadcastReceiver installResultReceiver;
    private boolean receiverRegistered = false;

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject result = new JSObject();
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String expectedSha256 = call.getString("sha256", "");

        if (rawUrl == null || !rawUrl.startsWith(ALLOWED_URL_PREFIX)) {
            call.reject("Invalid APK update URL.");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection connection = null;
            try {
                Context context = getContext();
                File updateDir = new File(context.getCacheDir(), UPDATE_DIR_NAME);
                if (!updateDir.exists() && !updateDir.mkdirs()) {
                    call.reject("Could not create update cache directory.");
                    return;
                }

                File apkFile = new File(updateDir, UPDATE_FILE_NAME);
                String normalizedExpected = expectedSha256 == null
                    ? ""
                    : expectedSha256.trim().toLowerCase(Locale.US);

                boolean alreadyValid = false;
                if (!normalizedExpected.isEmpty() && apkFile.exists() && apkFile.length() > 0) {
                    String existingHash = computeFileSha256(apkFile);
                    alreadyValid = normalizedExpected.equals(existingHash);
                }

                if (!alreadyValid) {
                    File tempFile = new File(updateDir, UPDATE_FILE_NAME + ".part");
                    if (tempFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        tempFile.delete();
                    }

                    URL url = new URL(rawUrl);
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(60000);
                    connection.setInstanceFollowRedirects(true);
                    connection.setRequestProperty("Accept", "application/vnd.android.package-archive,*/*");
                    connection.connect();

                    int statusCode = connection.getResponseCode();
                    if (statusCode < 200 || statusCode >= 300) {
                        call.reject("Download failed (HTTP " + statusCode + ").");
                        return;
                    }

                    long totalBytes = connection.getContentLengthLong();
                    long receivedBytes = 0L;
                    long lastEmitMs = 0L;

                    MessageDigest digest = MessageDigest.getInstance("SHA-256");

                    try (InputStream in = connection.getInputStream();
                         FileOutputStream out = new FileOutputStream(tempFile)) {
                        byte[] buffer = new byte[16 * 1024];
                        int read;
                        while ((read = in.read(buffer)) != -1) {
                            out.write(buffer, 0, read);
                            digest.update(buffer, 0, read);
                            receivedBytes += read;

                            long now = System.currentTimeMillis();
                            if (now - lastEmitMs >= PROGRESS_THROTTLE_MS) {
                                lastEmitMs = now;
                                emitProgress(receivedBytes, totalBytes);
                            }
                        }
                        out.flush();
                    }

                    emitProgress(receivedBytes, totalBytes > 0 ? totalBytes : receivedBytes);

                    String actualSha256 = toHex(digest.digest());
                    if (!normalizedExpected.isEmpty() && !normalizedExpected.equals(actualSha256)) {
                        //noinspection ResultOfMethodCallIgnored
                        tempFile.delete();
                        if (apkFile.exists()) {
                            //noinspection ResultOfMethodCallIgnored
                            apkFile.delete();
                        }
                        call.reject("APK checksum mismatch. Please retry.");
                        return;
                    }

                    if (apkFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        apkFile.delete();
                    }
                    if (!tempFile.renameTo(apkFile)) {
                        call.reject("Could not finalize downloaded APK file.");
                        return;
                    }
                } else {
                    long size = apkFile.length();
                    emitProgress(size, size);
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !context.getPackageManager().canRequestPackageInstalls()) {
                    Intent settingsIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.getPackageName())
                    );
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(settingsIntent);

                    JSObject result = new JSObject();
                    result.put("status", "needs_install_permission");
                    call.resolve(result);
                    return;
                }

                try {
                    installViaPackageInstallerSession(context, apkFile);
                } catch (Exception sessionError) {
                    // Fallback to FileProvider ACTION_VIEW if a custom ROM rejects PackageInstaller.Session
                    fallbackActionViewInstall(context, apkFile);
                }

                JSObject result = new JSObject();
                result.put("status", "installing");
                call.resolve(result);
            } catch (Exception e) {
                emitInstallStatus("failed", e.getMessage() != null ? e.getMessage() : "APK update failed.");
                call.reject(e.getMessage() != null ? e.getMessage() : "APK update failed.", e);
            } finally {
                if (connection != null) {
                    connection.disconnect();
                }
            }
        });
    }

    private void ensureInstallResultReceiver(Context context) {
        if (receiverRegistered) return;
        final String action = context.getPackageName() + INSTALL_RESULT_ACTION_SUFFIX;

        installResultReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                if (intent == null || !action.equals(intent.getAction())) return;

                int status = intent.getIntExtra(
                    PackageInstaller.EXTRA_STATUS,
                    PackageInstaller.STATUS_FAILURE
                );
                String statusMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);

                switch (status) {
                    case PackageInstaller.STATUS_PENDING_USER_ACTION: {
                        emitInstallStatus("pending_user_action", null);
                        Intent confirmIntent = extractParcelableIntent(intent);
                        if (confirmIntent != null) {
                            Activity activity = getActivity();
                            if (activity != null && !activity.isFinishing()) {
                                activity.startActivity(confirmIntent);
                            } else {
                                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                ctx.startActivity(confirmIntent);
                            }
                        } else {
                            emitInstallStatus("failed", "Android did not provide an install confirmation dialog.");
                        }
                        break;
                    }
                    case PackageInstaller.STATUS_SUCCESS:
                        emitInstallStatus("success", null);
                        break;
                    case PackageInstaller.STATUS_FAILURE_ABORTED:
                        emitInstallStatus("aborted", "Update cancelled.");
                        break;
                    default:
                        emitInstallStatus(
                            "failed",
                            statusMessage != null && !statusMessage.isEmpty()
                                ? statusMessage
                                : "Installation failed (code " + status + ")."
                        );
                        break;
                }
            }
        };

        ContextCompat.registerReceiver(
            context.getApplicationContext(),
            installResultReceiver,
            new IntentFilter(action),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        receiverRegistered = true;
    }

    @SuppressWarnings("deprecation")
    private Intent extractParcelableIntent(Intent source) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return source.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
        }
        return source.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    private void installViaPackageInstallerSession(Context context, File apkFile) throws Exception {
        ensureInstallResultReceiver(context);
        emitInstallStatus("preparing_session", null);

        PackageInstaller packageInstaller = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
            new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        params.setSize(apkFile.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }

        int sessionId = packageInstaller.createSession(params);
        PackageInstaller.Session session = null;
        try {
            session = packageInstaller.openSession(sessionId);
            try (InputStream in = new FileInputStream(apkFile);
                 OutputStream out = session.openWrite(UPDATE_FILE_NAME, 0, apkFile.length())) {
                byte[] buffer = new byte[16 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                session.fsync(out);
            }

            String action = context.getPackageName() + INSTALL_RESULT_ACTION_SUFFIX;
            Intent callbackIntent = new Intent(action);
            callbackIntent.setPackage(context.getPackageName());

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                flags |= PendingIntent.FLAG_MUTABLE;
            }

            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                context,
                sessionId,
                callbackIntent,
                flags
            );
            session.commit(pendingIntent.getIntentSender());
        } catch (Exception e) {
            if (session != null) {
                try {
                    session.abandon();
                } catch (Exception ignored) {
                    // Best-effort cleanup
                }
            }
            throw e;
        } finally {
            if (session != null) {
                session.close();
            }
        }
    }

    private void fallbackActionViewInstall(Context context, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity activity = getActivity();
        if (activity != null && !activity.isFinishing()) {
            activity.startActivity(installIntent);
        } else {
            context.startActivity(installIntent);
        }
        emitInstallStatus("pending_user_action", null);
    }

    @Override
    protected void handleOnDestroy() {
        if (receiverRegistered && installResultReceiver != null) {
            try {
                getContext().getApplicationContext().unregisterReceiver(installResultReceiver);
            } catch (Exception ignored) {
                // Already unregistered
            }
            receiverRegistered = false;
            installResultReceiver = null;
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private void emitInstallStatus(String status, String message) {
        JSObject payload = new JSObject();
        payload.put("status", status);
        if (message != null && !message.isEmpty()) {
            payload.put("message", message);
        }
        notifyListeners("installStatus", payload);
    }

    private void emitProgress(long receivedBytes, long totalBytes) {
        JSObject payload = new JSObject();
        payload.put("receivedBytes", receivedBytes);
        payload.put("totalBytes", totalBytes);
        int percent = totalBytes > 0
            ? (int) Math.min(100, Math.round((receivedBytes * 100.0) / totalBytes))
            : 0;
        payload.put("percent", percent);
        notifyListeners("downloadProgress", payload);
    }

    private String computeFileSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[16 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
        }
        return toHex(digest.digest());
    }

    private String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }
}
