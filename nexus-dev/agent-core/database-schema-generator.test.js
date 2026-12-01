import test from "node:test";
import assert from "node:assert/strict";
import {generateDatabaseSchema} from "./database-schema-generator.js";
const fields=[{name:"id",type:"INTEGER",primaryKey:true},{name:"title",type:"TEXT"},{name:"done",type:"INTEGER",nullable:true}];
test("generates create-only SQLite schema and parameterized repository",()=>{
 const result=generateDatabaseSchema({tableName:"tasks",fields});
 assert.equal(result.files.length,2);
 assert.ok(result.files.every(file=>file.type==="create"&&file.expectedContent===null));
 assert.match(result.files[0].content,/CREATE TABLE IF NOT EXISTS "tasks"/);
 assert.match(result.files[1].content,/VALUES \(\?, \?, \?\)/);
 assert.match(result.files[1].content,/db\.all\(SELECT_SQL, \[\]\)/);
});
test("supports schema-only generation",()=>{
 const result=generateDatabaseSchema({tableName:"events",fields,repository:false});
 assert.equal(result.files.length,1);
});
test("rejects unsafe identifiers and SQL types",()=>{
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks; DROP TABLE x",fields}));
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks",fields:[{name:"id",type:"INTEGER",primaryKey:true},{name:"body",type:"TEXT; DROP"}]}));
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks",fields:[{name:"id",primaryKey:true},{name:"id"}]}));
});
test("requires one non-null primary key and bounded fields",()=>{
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks",fields:[{name:"title"}]}));
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks",fields:[{name:"id",primaryKey:true,nullable:true}]}));
 assert.throws(()=>generateDatabaseSchema({tableName:"tasks",fields:Array.from({length:25},(_,i)=>({name:"f"+i,primaryKey:i===0}))}));
});
