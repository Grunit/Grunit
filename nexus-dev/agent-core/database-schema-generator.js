const TYPES=new Set(["TEXT","INTEGER","REAL","BLOB"]);
const MAX_FIELDS=24;
function identifier(value,label){
 const name=String(value||"").trim();
 if(!/^[a-z][a-z0-9_]{0,47}$/i.test(name))throw new TypeError("Invalid "+label);
 return name;
}
function normalizeField(field){
 const name=identifier(field?.name,"field name");
 const type=String(field?.type||"TEXT").toUpperCase();
 if(!TYPES.has(type))throw new TypeError("Unsupported SQLite type for "+name);
 return Object.freeze({name,type,primaryKey:field?.primaryKey===true,nullable:field?.nullable===true,unique:field?.unique===true});
}
function quote(name){return '"'+name.replace(/"/g,'""')+'"';}
function op(path,content){return {type:"create",path,content,expectedContent:null};}
export function generateDatabaseSchema({tableName,fields,repository=true}={}){
 const table=identifier(tableName,"table name");
 if(!Array.isArray(fields)||fields.length===0||fields.length>MAX_FIELDS)throw new TypeError("Database fields must contain 1 to "+MAX_FIELDS+" entries");
 const normalized=fields.map(normalizeField),seen=new Set();
 for(const field of normalized){if(seen.has(field.name))throw new Error("Duplicate database field: "+field.name);seen.add(field.name);}
 const primary=normalized.filter(field=>field.primaryKey);
 if(primary.length!==1)throw new Error("Exactly one primary key is required");
 if(primary[0].nullable)throw new Error("Primary key cannot be nullable");
 const definitions=normalized.map(field=>{
  let line=quote(field.name)+" "+field.type;
  if(field.primaryKey)line+=" PRIMARY KEY";
  if(!field.nullable&&!field.primaryKey)line+=" NOT NULL";
  if(field.unique&&!field.primaryKey)line+=" UNIQUE";
  return "  "+line;
 });
 const schema="CREATE TABLE IF NOT EXISTS "+quote(table)+" (\n"+definitions.join(",\n")+"\n);\n";
 const files=[op("database/schema.sql",schema)];
 if(repository){
  const names=normalized.map(f=>f.name),key=primary[0].name;
  const placeholders=names.map(()=>"?").join(", ");
  const insert="INSERT INTO "+quote(table)+" ("+names.map(quote).join(", ")+") VALUES ("+placeholders+")";
  const select="SELECT "+names.map(quote).join(", ")+" FROM "+quote(table);
  const source=[
   '"use strict";',
   'const TABLE = '+JSON.stringify(table)+';',
   'const FIELDS = Object.freeze('+JSON.stringify(names)+');',
   'const KEY = '+JSON.stringify(key)+';',
   'const INSERT_SQL = '+JSON.stringify(insert)+';',
   'const SELECT_SQL = '+JSON.stringify(select)+';',
   'export function create'+table.replace(/(^|_)([a-z])/g,(_,a,b)=>b.toUpperCase())+'Repository(db) {',
   '  if (!db || typeof db.run !== "function" || typeof db.all !== "function" || typeof db.get !== "function") throw new TypeError("SQLite adapter must provide run, all, and get");',
   '  return Object.freeze({',
   '    async insert(record) {',
   '      if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("Record object required");',
   '      const values = FIELDS.map(field => Object.prototype.hasOwnProperty.call(record, field) ? record[field] : null);',
   '      if (values.some(value => value === undefined)) throw new TypeError("Undefined field value");',
   '      return db.run(INSERT_SQL, values);',
   '    },',
   '    async list() { return db.all(SELECT_SQL, []); },',
   '    async findById(id) { return db.get(SELECT_SQL + " WHERE "+JSON.stringify(KEY)+" = ?", [id]); },',
   '    async remove(id) { return db.run("DELETE FROM "+JSON.stringify(TABLE)+" WHERE "+JSON.stringify(KEY)+" = ?", [id]); }',
   '  });',
   '}'
  ].join("\n")+"\n";
  files.push(op("database/"+table+"-repository.js",source));
 }
 return Object.freeze({tableName:table,fields:normalized,files,requiresApproval:true,networkAllowed:false,notes:["SQL uses validated identifiers and a fixed SQLite type allowlist.","Repository requires an injected SQLite adapter with run/all/get methods; no driver or network client is bundled.","Review nullable and unique constraints before applying the migration."]});
}
