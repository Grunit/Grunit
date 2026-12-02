/**
 * Deterministic Android project scaffold generator.
 * Produces an in-memory proposal only; it never writes files or runs Gradle.
 * The host must show the file list and obtain explicit approval before applying it.
 */
(function (root) {
  "use strict";

  const MAX_APP_NAME = 48;
  const PACKAGE_PART = /^[a-z][a-z0-9_]{0,39}$/;

  function cleanAppName(value) {
    const name = String(value || "").trim().replace(/[^\p{L}\p{N} _&'".-]/gu, "").replace(/\s+/g, " ");
    if (!name || name.length > MAX_APP_NAME) throw new TypeError("Название приложения должно содержать 1–48 допустимых символов");
    return name;
  }

  function cleanPackageName(value) {
    const name = String(value || "").trim();
    const parts = name.split(".");
    if (parts.length < 2 || parts.length > 6 || parts.some(part => !PACKAGE_PART.test(part))) {
      throw new TypeError("Некорректный package name: используйте 2–6 частей, например com.example.myapp");
    }
    return name;
  }

  function generateAndroidProject(options) {
    if (!options || typeof options !== "object") throw new TypeError("Project options are required");
    const appName = cleanAppName(options.appName);
    const packageName = cleanPackageName(options.packageName);
    const packagePath = packageName.replace(/\./g, "/");
    const javaFile = packagePath + "/MainActivity.java";
    const files = {
      "settings.gradle": `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }
rootProject.name = "${appName.replace(/["\\\\]/g, "")}"
include(":app")
`,
      "build.gradle": `plugins {
    id 'com.android.application' version '8.7.3' apply false
}
`,
      "app/build.gradle": `plugins { id 'com.android.application' }

android {
    namespace '${packageName}'
    compileSdk 35
    defaultConfig {
        applicationId '${packageName}'
        minSdk 23
        targetSdk 35
        versionCode 1
        versionName '1.0'
    }
}
`,
      "app/src/main/AndroidManifest.xml": `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:theme="@android:style/Theme.Material.Light.NoActionBar" android:label="${appName.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
      ["app/src/main/java/" + javaFile]: `package ${packageName};

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;

public final class MainActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        TextView title = new TextView(this);
        title.setText("${appName.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}");
        title.setTextSize(24);
        title.setGravity(Gravity.CENTER);
        setContentView(title);
    }
}
`
    };
    const paths = Object.keys(files);
    if (paths.length > 20 || paths.some(path => path.startsWith("/") || path.split("/").includes(".."))) {
      throw new Error("Generated project exceeded safe path limits");
    }
    return Object.freeze({
      kind: "android-java",
      appName,
      packageName,
      files: Object.freeze(files),
      fileCount: paths.length,
      totalBytes: paths.reduce((sum, path) => sum + path.length + files[path].length, 0),
      requiresApproval: true,
      writesFiles: false,
      runsBuild: false
    });
  }

  const api = { generateAndroidProject, cleanAppName, cleanPackageName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.NexusProjectGenerator = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
