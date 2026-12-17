"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const dictionary=JSON.parse(fs.readFileSync(path.join(root,"ru.json"),"utf8"));
const contexts=JSON.parse(fs.readFileSync(path.join(root,"contexts.json"),"utf8"));
const corrections=JSON.parse(fs.readFileSync(path.join(root,"corrections.json"),"utf8"));
const original=Object.fromEntries(Object.entries(corrections).map(([k,v])=>[k,v.expected]));
const special=Object.keys(corrections)[0];
const group=Object.keys(contexts)[0];
const field=Object.keys(contexts[group])[0];
original[group]={existing_builtin:"Существующий перевод"};

const source=fs.readFileSync(path.join(root,"payload","dictionary.js"),"utf8");
let timer=[];
const locale={curr:"en",_cache:{ru:{...original}},
  ext({ru}){for(const [k,v] of Object.entries(ru))if(!(k in this._cache.ru))this._cache.ru[k]=v;},
  load(lang){this.curr=lang;},
  i18n(key,ctx){return this.curr==="ru"?(this._cache.ru["@@"+ctx]?.[key]??this._cache.ru[key]??key):key;},
  isSupportedLangCode(lang){return lang==="ru"||lang==="en";}
};
function run(){vm.runInNewContext(source,{Locale:locale,console:{info(){},error(e){throw Error(e);}},setTimeout(fn){timer.push(fn);}});for(const fn of timer)fn();timer=[];}
run();
assert.equal(locale.curr,"ru");
for(const [k,v] of Object.entries(dictionary))assert.equal(locale.i18n(k),v,k);
for(const [k,v] of Object.entries(corrections))assert.equal(locale.i18n(k),v.replacement,k);
for(const [ns, fields] of Object.entries(contexts))for(const [key,value] of Object.entries(fields))
  assert.equal(locale.i18n(key,ns.slice(2)),value,ns+" / "+key);
assert.equal(locale._cache.ru[group].existing_builtin,"Существующий перевод");
run();assert.equal(locale.curr,"ru");
locale._cache.ru[special]="неизвестный перевод";
run();assert.equal(locale.i18n(special),"неизвестный перевод");
assert.equal(locale.i18n("IQHA-custom-net-xyz"),"IQHA-custom-net-xyz");
locale._cache.ru[group][field]="Существующий перевод из другой сборки";
run();assert.equal(locale._cache.ru[group][field],"Существующий перевод из другой сборки");
const malformed=Object.keys(contexts).find(k=>k!==group);
locale._cache.ru[malformed]="Unexpected non-object context";
run();assert.equal(locale._cache.ru[malformed],"Unexpected non-object context");
console.log("Nested contexts: "+Object.values(contexts).reduce((n,g)=>n+Object.keys(g).length,0)+" lookups, shallow merge fallback, existing strings/groups preserved.");

console.log("Dictionary fixture:",Object.keys(dictionary).length,"additions,",Object.keys(corrections).length,"guarded corrections; activation, repetition, unknown key and unexpected prior translation PASS.");
