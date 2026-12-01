const MAX_LABEL=100,MAX_ID=48;
function cleanText(value,label){
 const text=String(value??"").trim();
 if(!text||text.length>MAX_LABEL||/[\u0000-\u001f]/.test(text))throw new TypeError("Invalid "+label);
 return text;
}
function safeId(value){
 const id=String(value||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 if(!id||id.length>MAX_ID||! /^[a-z][a-z0-9-]*$/.test(id))throw new TypeError("Invalid screen id");
 return id;
}
function xml(value){return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
function html(value){return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function op(path,content){return {type:"create",path,content,expectedContent:null};}
export function generateUiScreen({platform="web",screenId,title,description="Welcome to your new screen",actionLabel="Continue"}={}){
 const id=safeId(screenId),heading=cleanText(title,"title"),intro=cleanText(description,"description"),action=cleanText(actionLabel,"action label");
 if(platform==="web"){
  const safeTitle=html(heading),safeIntro=html(intro),safeAction=html(action);
  return Object.freeze({platform,screenId:id,files:[
   op("screens/"+id+".html",[
    '<section class="screen screen-'+id+'" aria-labelledby="'+id+'-title">',
    '  <h1 id="'+id+'-title">'+safeTitle+'</h1>','  <p>'+safeIntro+'</p>',
    '  <button type="button" data-screen-action="'+id+'">'+safeAction+'</button>',
    '  <p role="status" aria-live="polite" data-screen-status="'+id+'">Ready</p>','</section>'
   ].join("\n")+"\n"),
   op("screens/"+id+".css",[
    '.screen-'+id+' { display: grid; gap: 1rem; max-width: 42rem; padding: 2rem; border-radius: 1rem; }',
    '.screen-'+id+' button { justify-self: start; padding: .75rem 1.25rem; border: 0; border-radius: .6rem; cursor: pointer; }',
    '.screen-'+id+' button:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }'
   ].join("\n")+"\n"),
   op("screens/"+id+".js",[
    '"use strict";','const screenAction = document.querySelector(\'[data-screen-action="'+id+'"]\');',
    'const screenStatus = document.querySelector(\'[data-screen-status="'+id+'"]\');',
    'if (screenAction && screenStatus) screenAction.addEventListener("click", () => { screenStatus.textContent = "Action received"; });'
   ].join("\n")+"\n")
  ],requiresApproval:true,networkAllowed:false});
 }
 if(platform==="android"){
  const layoutId=id.replace(/-/g,"_");
  return Object.freeze({platform,screenId:id,files:[
   op("app/src/main/res/layout/"+layoutId+"_screen.xml",[
    '<?xml version="1.0" encoding="utf-8"?>',
    '<ScrollView xmlns:android="http://schemas.android.com/apk/res/android" android:layout_width="match_parent" android:layout_height="match_parent">',
    '  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical" android:padding="24dp">',
    '    <TextView android:id="@+id/'+layoutId+'_title" android:layout_width="match_parent" android:layout_height="wrap_content" android:text="'+xml(heading)+'" android:textSize="28sp" android:accessibilityHeading="true" />',
    '    <TextView android:id="@+id/'+layoutId+'_description" android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="12dp" android:text="'+xml(intro)+'" android:textSize="16sp" />',
    '    <Button android:id="@+id/'+layoutId+'_action" android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="24dp" android:text="'+xml(action)+'" />',
    '  </LinearLayout>','</ScrollView>'
   ].join("\n")+"\n")
  ],requiresApproval:true,networkAllowed:false,notes:["Add the generated layout to an Activity or Fragment explicitly.","View binding and navigation wiring are intentionally not assumed."]});
 }
 throw new Error("Unsupported UI platform");
}
