import test from "node:test";
import assert from "node:assert/strict";
import {analyzeUiQuality} from "./ui-quality-diagnostics.mjs";
test("detects images without alt text",()=>{
 const r=analyzeUiQuality([{path:"index.html",content:'<img src="hero.png"><img src="decoration.png" alt="">'}]);
 assert.equal(r.findings.length,1);assert.equal(r.findings[0].code,"UI_IMAGE_ALT_MISSING");
});
test("detects unlabeled form controls and accepts explicit labels",()=>{
 const r=analyzeUiQuality([{path:"form.html",content:'<label for="email">Email</label><input id="email"><input type="text"><select aria-label="Country"></select>'}]);
 assert.equal(r.findings.length,1);assert.equal(r.findings[0].code,"UI_FORM_CONTROL_UNLABELED");
});
test("detects non-semantic click targets and icon-only buttons",()=>{
 const r=analyzeUiQuality([{path:"App.jsx",content:'<div onClick={save}>Save</div><div role="button" tabIndex={0} onClick={save}>Save</div><button><svg /></button><button aria-label="Close"><svg /></button>'}]);
 assert.ok(r.findings.some(x=>x.code==="UI_CLICK_TARGET_NOT_KEYBOARD_ACCESSIBLE"));
 assert.ok(r.findings.some(x=>x.code==="UI_BUTTON_NAME_MISSING"));
});
test("ignores non-markup files and bounds individual source size",()=>{
 const r=analyzeUiQuality([{path:"logic.js",content:'<img>'},{path:"large.html",content:"x".repeat(50001)}]);
 assert.equal(r.findings.length,0);
});
