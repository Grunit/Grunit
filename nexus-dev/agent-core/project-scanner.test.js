'use strict';
const assert=require('node:assert/strict');
const {analyzeProjectFiles,scanWorkspace}=require('./project-scanner');
(async()=>{
 const result=analyzeProjectFiles(['src/main.js','package.json','tsconfig.json','AndroidManifest.xml','node_modules/a.js','../escape','src/app.ts','index.html']);
 assert.equal(result.fileCount,6);
 assert.deepEqual(result.technologies,['javascript/node','typescript']);
 assert.ok(result.projectHints.includes('android-native'));
 assert.ok(result.projectHints.includes('web-app'));
 assert.equal(result.extensions.js,1);
 await assert.rejects(()=>analyzeProjectFiles(Array(10001).fill('x.js')),/limit/);
 await assert.rejects(()=>scanWorkspace({listFiles:async()=>['../bad']}),/adapter/);
 const scan=await scanWorkspace({listFiles:async()=>['src/main.kt','build.gradle.kts','AndroidManifest.xml']});
 assert.equal(scan.fileCount,3);assert.ok(scan.technologies.includes('android/kotlin-gradle'));
 console.log('project scanner tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
