const PROFILES=Object.freeze({
 "node-test":{executable:"npm",args:["test"]},
 "web-build":{executable:"npm",args:["run","build"]},
 "android-debug":{executable:"./gradlew",args:["assembleDebug"]},
 "android-test":{executable:"./gradlew",args:["test"]}
});
/** Runs only predefined project verification profiles through an approval-gated runner. */
export function createProjectVerifier(runCommand){
 if(typeof runCommand!=="function")throw new TypeError("runCommand required");
 return async function verify(profile){
  const spec=PROFILES[profile];if(!spec)throw new Error("Unknown verification profile");
  const result=await runCommand({...spec});
  return Object.freeze({profile,status:result.status,exitCode:result.exitCode??null,stdout:result.stdout||"",stderr:result.stderr||"",passed:result.status==="passed"});
 };
}
export function listVerificationProfiles(){return Object.keys(PROFILES);}
