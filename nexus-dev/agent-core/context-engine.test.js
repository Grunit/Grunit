import assert from "node:assert/strict";
import { retrieveProjectContext } from "./context-engine.js";
const docs = [
 {path:"src/auth.js",symbols:["login","AuthService"],content:"function login() { verifyToken(); }"},
 {path:"src/cart.js",symbols:["addItem"],content:"function addItem() { updateCart(); }"},
 {path:"README.md",symbols:[],content:"Authentication and login overview"},
];
const result = retrieveProjectContext("login authentication", docs);
assert.ok(result.selected.some(d=>d.path==="src/auth.js"));
assert.ok(result.context.includes("src/auth.js"));
assert.ok(result.chars<=6000);
assert.throws(()=>retrieveProjectContext("",docs),/Query/);
assert.throws(()=>retrieveProjectContext("login",[{}]),/Invalid document/);
console.log("context engine tests passed");
