const assert=require("assert");
const parser=require("./task-intent-parser");
const feature=parser.parseTaskIntent("Добавь экран настроек и обнови MainActivity.kt срочно");
assert.equal(feature.type,"feature");assert.equal(feature.language,"ru");assert.equal(feature.urgency,true);assert.deepEqual(feature.fileHints,["MainActivity.kt"]);
const bug=parser.parseTaskIntent("Исправь ошибку в parser.js");assert.equal(bug.type,"bugfix");assert.deepEqual(bug.fileHints,["parser.js"]);
const explain=parser.parseTaskIntent("Explain how this module works");assert.equal(explain.type,"explain");assert.equal(explain.language,"en");
const neutral=parser.parseTaskIntent("Привет");assert.equal(neutral.type,"general");
assert.throws(()=>parser.parseTaskIntent(""));assert.throws(()=>parser.parseTaskIntent("x".repeat(6001)));
console.log("task-intent parser tests passed");
