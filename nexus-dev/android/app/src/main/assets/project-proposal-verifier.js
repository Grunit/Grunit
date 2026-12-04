/** Deterministic, offline validation for an AI-generated Android project proposal. */
const REQUIRED_FILES = [
  "settings.gradle",
  "build.gradle",
  "gradle.properties",
  "app/build.gradle",
  "app/src/main/AndroidManifest.xml"
];
const MAX_FILES = 20;
const MAX_BYTES = 5 * 1024 * 1024;

function fail(summary, details = []) {
  return { passed: false, summary, details };
}
function pass(summary, details = []) {
  return { passed: true, summary, details };
}
function readProposal(proposal) {
  if (!proposal || typeof proposal !== "object" || !proposal.files || typeof proposal.files !== "object" || Array.isArray(proposal.files)) {
    throw new TypeError("Сначала создай предпросмотр Android-проекта.");
  }
  return proposal.files;
}
export function verifyProposalPaths(proposal) {
  const files = readProposal(proposal), names = Object.keys(files);
  const invalid = [];
  let total = 0;
  if (names.length < 6 || names.length > MAX_FILES) return fail("Количество файлов должно быть от 6 до 20.", [String(names.length)]);
  for (const path of names) {
    if (typeof path !== "string" || !path || path.startsWith("/") || /^[A-Za-z]:/.test(path) ||
        path.includes("\\") || path.split("/").some(part => !part || part === "." || part === ".." || !/^[a-zA-Z0-9_.-]+$/.test(part))) {
      invalid.push("Недопустимый путь: " + String(path));
      continue;
    }
    if (typeof files[path] !== "string") invalid.push("Содержимое должно быть текстом: " + path);
    else total += new TextEncoder().encode(files[path]).length;
  }
  if (invalid.length) return fail("Обнаружены небезопасные пути или типы файлов.", invalid.slice(0, 10));
  if (total > MAX_BYTES) return fail("Исходники превышают лимит 5 МБ.", [total + " байт"]);
  return pass("Пути безопасны, все файлы текстовые; объём " + total + " байт.", [names.length + " файлов"]);
}
export function verifyRequiredAndroidFiles(proposal) {
  const files = readProposal(proposal);
  const missing = REQUIRED_FILES.filter(path => typeof files[path] !== "string");
  if (missing.length) return fail("Не хватает обязательных Android-файлов.", missing);
  const settings = files["settings.gradle"];
  const rootBuild = files["build.gradle"];
  const appBuild = files["app/build.gradle"];
  const manifest = files["app/src/main/AndroidManifest.xml"];
  const gradleProps = files["gradle.properties"];
  const checks = [
    [/include\s*\(?\s*['"]:\s*app['"]/.test(settings), "settings.gradle должен подключать модуль :app"],
    [/com\.android\.application['"]?\s+version\s+['"]8\.7\.3['"]/.test(rootBuild), "Ожидается Android Gradle Plugin 8.7.3"],
    [/compileSdk\s+35/.test(appBuild), "compileSdk должен быть 35"],
    [/minSdk\s+23/.test(appBuild), "minSdk должен быть 23"],
    [/targetSdk\s+35/.test(appBuild), "targetSdk должен быть 35"],
    [/android:name=/.test(manifest) && /android.intent.action.MAIN/.test(manifest) && /android.intent.category.LAUNCHER/.test(manifest), "В манифесте должна быть launcher Activity"],
    [/^\s*org\.gradle\.jvmargs=/m.test(gradleProps), "В gradle.properties отсутствуют базовые настройки JVM"]
  ];
  const errors = checks.filter(([ok]) => !ok).map(([, message]) => message);
  return errors.length ? fail("Конфигурация Android-проекта неполная.", errors) : pass("Обязательные файлы и базовая конфигурация Android найдены.");
}
export function verifyPackageAndLauncher(proposal) {
  const files = readProposal(proposal);
  const appBuild = String(files["app/build.gradle"] || "");
  const manifest = String(files["app/src/main/AndroidManifest.xml"] || "");
  const packageName = String(proposal.packageName || "").trim();
  const appId = appBuild.match(/applicationId\s+['"]([a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+)['"]/);
  const namespace = appBuild.match(/namespace\s+['"]([a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+)['"]/);
  const errors = [];
  if (!packageName || !appId || appId[1] !== packageName) errors.push("applicationId не совпадает с packageName предложения.");
  if (!namespace || namespace[1] !== packageName) errors.push("namespace не совпадает с packageName предложения.");
  const activity = manifest.match(/<activity\b[\s\S]*?android:name=['"]([^'"]+)['"][\s\S]*?<\/activity>/);
  if (!activity || !/android.intent.action.MAIN/.test(activity[0]) || !/android.intent.category.LAUNCHER/.test(activity[0])) {
    errors.push("Не найдена Activity с MAIN и LAUNCHER.");
  } else {
    const activityName = activity[1];
    const javaPath = "app/src/main/java/" + packageName.replace(/\./g, "/") + "/" + (activityName.endsWith(".MainActivity") || activityName === ".MainActivity" ? "MainActivity" : activityName.split(".").pop()) + ".java";
    if (typeof files[javaPath] !== "string") errors.push("Не найден Java-файл launcher Activity: " + javaPath);
    else if (!new RegExp("\\bclass\\s+" + activityName.split(".").pop() + "\\b").test(files[javaPath])) errors.push("Java-файл не объявляет launcher-класс " + activityName.split(".").pop() + ".");
  }
  return errors.length ? fail("Проверка package и точки входа не пройдена.", errors) : pass("applicationId, namespace и launcher Activity согласованы.");
}
export function verifyAndroidProposal(proposal) {
  const checks = [
    ["paths", verifyProposalPaths],
    ["android-files", verifyRequiredAndroidFiles],
    ["launcher", verifyPackageAndLauncher]
  ].map(([id, verify]) => ({ id, ...verify(proposal) }));
  return { passed: checks.every(check => check.passed), checks };
}

export function verifyBuildReceipt(result, expectedPackage) {
  const errors = [];
  if (!result || result.ok !== true) errors.push("Сборка не сообщила об успешном завершении.");
  if (!expectedPackage || result?.packageName !== expectedPackage) errors.push("APK packageName не совпадает с проверенным проектом.");
  if (!Number.isSafeInteger(result?.apkBytes) || result.apkBytes < 4 || result.apkBytes > 300 * 1024 * 1024) errors.push("Размер APK отсутствует или выходит за допустимые пределы.");
  if (typeof result?.savedPath !== "string" || !result.savedPath.trim()) errors.push("Не подтверждён путь сохранённого APK.");
  return errors.length ? fail("Результат сборки не прошёл проверку.", errors) :
    pass("APK сохранён; packageName и размер подтверждены.", [result.savedPath, result.apkBytes + " байт"]);
}
