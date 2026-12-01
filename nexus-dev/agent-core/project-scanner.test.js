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
 assert.throws(()=>analyzeProjectFiles(Array(10001).fill('x.js')),/limit/);
 const scan=await scanWorkspace({listFiles:async()=>['../bad']});assert.equal(scan.fileCount,0);
 const scan2=await scanWorkspace({listFiles:async()=>['src/main.kt','build.gradle.kts','AndroidManifest.xml']});
 assert.equal(scan2.fileCount,3);assert.ok(scan2.technologies.includes('android/kotlin-gradle'));
 console.log('project scanner tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
