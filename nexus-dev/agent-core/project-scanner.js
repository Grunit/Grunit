'use strict';
const MAX_FILES = 10000;
const SKIP_DIRS = new Set(['.git','node_modules','vendor','build','dist','.gradle','.idea']);
const MANIFESTS = {
 'package.json':'javascript/node','tsconfig.json':'typescript','pyproject.toml':'python','requirements.txt':'python',
 'Cargo.toml':'rust','go.mod':'go','pom.xml':'java/maven','build.gradle':'android/java-gradle',
 'build.gradle.kts':'android/kotlin-gradle','pubspec.yaml':'flutter/dart','composer.json':'php'
};
function safeRelativePath(p) {
 if (typeof p !== 'string' || !p || p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false;
 const normalized=p.replace(/\\/g,'/');
 return !normalized.split('/').some(part=>part==='..');
}
function analyzeProjectFiles(paths) {
 if (!Array.isArray(paths)) throw new Error('file list must be an array');
 if (paths.length>MAX_FILES) throw new Error('project file limit exceeded');
 const clean=paths.filter(p=>safeRelativePath(p)).map(p=>p.replace(/\\/g,'/')).filter(p=>!p.split('/').some(part=>SKIP_DIRS.has(part)));
 const manifestFiles=clean.filter(p=>Object.hasOwn(MANIFESTS,p.split('/').pop()));
 const technologies=[...new Set(manifestFiles.map(p=>MANIFESTS[p.split('/').pop()]))];
 const extensions={};
 for(const p of clean){const ext=p.includes('.')?p.split('.').pop().toLowerCase():'(no extension)';extensions[ext]=(extensions[ext]||0)+1;}
 const ranked=Object.entries(extensions).sort((a,b)=>b[1]-a[1]).slice(0,8);
 const likelyAndroid=clean.some(p=>p==='AndroidManifest.xml'||p.endsWith('/AndroidManifest.xml'));
 const likelyWeb=clean.some(p=>p.endsWith('.html'))&&clean.some(p=>p.endsWith('.js')||p.endsWith('.ts'));
 return Object.freeze({fileCount:clean.length,manifestFiles:Object.freeze(manifestFiles),technologies:Object.freeze(technologies),
 extensions:Object.freeze(Object.fromEntries(ranked)),projectHints:Object.freeze([...(likelyAndroid?['android-native']:[]),...(likelyWeb?['web-app']:[])]),
 files:Object.freeze(clean.slice(0,MAX_FILES))});
}
async function scanWorkspace(adapter,options={}) {
 if(!adapter||typeof adapter.listFiles!=='function')throw new Error('workspace listFiles adapter required');
 const max=Number.isInteger(options.maxFiles)?Math.min(Math.max(options.maxFiles,1),MAX_FILES):MAX_FILES;
 const paths=await adapter.listFiles({maxFiles:max,exclude:[...SKIP_DIRS]});
 if(!Array.isArray(paths))throw new Error('adapter listFiles must return an array');
 if(paths.length>max)throw new Error('workspace scan file limit exceeded');
 return analyzeProjectFiles(paths);
}
module.exports={MAX_FILES,analyzeProjectFiles,scanWorkspace,safeRelativePath};
