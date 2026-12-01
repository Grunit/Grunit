const MAX_NAME=60;
const TEMPLATES=Object.freeze([
 {id:"android-kotlin-basic",name:"Android Kotlin starter",platform:"android",description:"Single-activity Android application using Kotlin and Gradle Kotlin DSL."},
 {id:"web-vanilla",name:"Offline web starter",platform:"web",description:"Dependency-free HTML, CSS, and JavaScript application."}
]);
function safeName(value){const name=String(value||"").trim();if(!name||name.length>MAX_NAME||/[<>\u0000-\u001f]/.test(name))throw new TypeError("Invalid project name");return name;}
function safePackage(value){const p=String(value||"").trim();if(p.length>180||!/^(?:[a-z][a-z0-9_]*)(?:\.[a-z][a-z0-9_]*){1,8}$/.test(p))throw new TypeError("Invalid Java package identifier");return p;}
function xml(value){return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
function kotlinText(value){return value.replace(/\\/g,"\\\\").replace(/"/g,'\\"').replace(/\$/g,"\\$");}
function html(value){return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function file(path,content){return {operation:"create",path,content,expectedContent:null};}
function android(name,pkg){
 const safe=xml(name),pkgPath=pkg.replace(/\./g,"/");
 return [
 file("settings.gradle.kts",[
 'pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }',
 'dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }',
 'rootProject.name = "'+safe+'"','include(":app")'
 ].join("\n")+"\n"),
 file("build.gradle.kts",[
 'plugins {','    id("com.android.application") version "8.7.3" apply false',
 '    id("org.jetbrains.kotlin.android") version "2.0.21" apply false','}'
 ].join("\n")+"\n"),
 file("app/build.gradle.kts",[
 'plugins {','    id("com.android.application")','    id("org.jetbrains.kotlin.android")','}',
 'android {','    namespace = "'+pkg+'"','    compileSdk = 35','    defaultConfig {',
 '        applicationId = "'+pkg+'"','        minSdk = 23','        targetSdk = 35',
 '        versionCode = 1','        versionName = "1.0"','    }','    compileOptions {',
 '        sourceCompatibility = JavaVersion.VERSION_17','        targetCompatibility = JavaVersion.VERSION_17',
 '    }','    kotlinOptions { jvmTarget = "17" }','}',
 'dependencies {','    implementation("androidx.core:core-ktx:1.15.0")','}'
 ].join("\n")+"\n"),
 file("app/src/main/AndroidManifest.xml",[
 '<manifest xmlns:android="http://schemas.android.com/apk/res/android">','    <application android:label="'+safe+'" android:theme="@android:style/Theme.Material.Light.NoActionBar">',
 '        <activity android:name=".MainActivity" android:exported="true">','            <intent-filter>',
 '                <action android:name="android.intent.action.MAIN" />','                <category android:name="android.intent.category.LAUNCHER" />',
 '            </intent-filter>','        </activity>','    </application>','</manifest>'
 ].join("\n")+"\n"),
 file("app/src/main/java/"+pkgPath+"/MainActivity.kt",[
 "package "+pkg,"","import android.app.Activity","import android.os.Bundle","import android.view.Gravity","import android.widget.TextView","","class MainActivity : Activity() {",
 "    override fun onCreate(savedInstanceState: Bundle?) {","        super.onCreate(savedInstanceState)","        val title = TextView(this).apply {",
 '            text = "'+kotlinText(name)+'"',"            textSize = 24f","            gravity = Gravity.CENTER","            contentDescription = text","        }",
 "        setContentView(title)","    }","}"
 ].join("\n")+"\n"),
 file("README.md",[
 "# "+name,"","Starter Android application built with Kotlin and Gradle Kotlin DSL.","","## Build prerequisites",
 "- JDK 17","- Android SDK with platform 35 and build tools installed","- Gradle 8.9 or a compatible Gradle installation","","## First build",
 "1. Review Android Gradle Plugin and Kotlin plugin versions in build.gradle.kts.",
 "2. Generate and commit a Gradle wrapper using an installed Gradle distribution: gradle wrapper --gradle-version 8.9.",
 "3. Configure ANDROID_HOME or local.properties for your local SDK.","4. Run ./gradlew test assembleDebug.","",
 "The template intentionally does not include a wrapper JAR or generated binary files. Dependency resolution requires a configured Gradle cache or network access. No build has been run by template generation."
 ].join("\n")+"\n")
 ];
}
function web(name){
 const title=html(name);
 return [
 file("index.html",[
 '<!doctype html>','<html lang="en">','<head>','  <meta charset="utf-8">',
 '  <meta name="viewport" content="width=device-width, initial-scale=1">',
 '  <meta name="theme-color" content="#101827">','  <title>'+title+'</title>',
 '  <link rel="stylesheet" href="./styles.css">','  <script src="./app.js" defer></script>',
 '</head>','<body>','  <main class="shell">','    <p class="eyebrow">OFFLINE-FIRST STARTER</p>',
 '    <h1 id="app-title">'+title+'</h1>','    <p class="intro">Your project workspace is ready.</p>',
 '    <button id="action" type="button">Get started</button>','    <p id="status" role="status" aria-live="polite">Ready</p>',
 '  </main>','</body>','</html>'
 ].join("\n")+"\n"),
 file("styles.css",[
 ':root { color-scheme: dark; font-family: system-ui, sans-serif; background: #101827; color: #f4f7fb; }',
 '* { box-sizing: border-box; }','body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 24px; }',
 '.shell { width: min(100%, 640px); padding: clamp(24px, 6vw, 56px); border: 1px solid #334155; border-radius: 24px; background: #172235; }',
 '.eyebrow { color: #7dd3fc; font-size: .75rem; letter-spacing: .16em; }',
 'h1 { font-size: clamp(2rem, 8vw, 4rem); margin: 16px 0; }','.intro, #status { color: #cbd5e1; }',
 'button { border: 0; border-radius: 12px; padding: 14px 20px; background: #38bdf8; color: #082f49; font: inherit; font-weight: 700; cursor: pointer; }',
 'button:focus-visible { outline: 3px solid #f8fafc; outline-offset: 3px; }'
 ].join("\n")+"\n"),
 file("app.js",[
 '"use strict";','const action = document.querySelector("#action");','const status = document.querySelector("#status");',
 'action.addEventListener("click", () => {','  status.textContent = "Your app is running. Start building!";','});'
 ].join("\n")+"\n"),
 file("README.md",[
 "# "+name,"","A dependency-free web starter that works without a build tool.","","## Run",
 "Open index.html in a modern browser or serve this folder with any static file server.","","## Structure",
 "- index.html — accessible page structure","- styles.css — responsive base styling","- app.js — small interaction example","",
 "The starter makes no network requests and includes no third-party dependencies."
 ].join("\n")+"\n")
 ];
}
export function listProjectTemplates(){return TEMPLATES.map(x=>({...x}));}
export function createProjectTemplate({templateId,projectName,packageId="com.example.app"}={}){
 const name=safeName(projectName),id=String(templateId||"");let files;
 if(id==="android-kotlin-basic")files=android(name,safePackage(packageId));
 else if(id==="web-vanilla")files=web(name);
 else throw new Error("Unknown project template");
 return Object.freeze({templateId:id,projectName:name,files,requiresApproval:true,networkAllowed:false,
 notes:id==="android-kotlin-basic"?["Review plugin versions and SDK requirements before building.","Generate the Gradle wrapper on a trusted host; the wrapper JAR is intentionally not included.","All file operations are create-only and must pass the workspace quality gate and explicit approval."]:["Static files only; no package installation or network access is needed.","All file operations are create-only and must pass the workspace quality gate and explicit approval."]});
}
export {TEMPLATES};
