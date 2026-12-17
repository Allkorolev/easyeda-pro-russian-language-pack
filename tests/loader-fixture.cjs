"use strict";
const assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../payload");
const source=fs.readFileSync(path.join(root,"loader.cjs"),"utf8");

async function scenario({url="https://client/editor?cll=warn",disabled=false,noLayer=false,ready=true,russian=[true],navigate=false}={}){
  const app=new EventEmitter();
  const timers=new Map();let seq=0, dict=0, overlay=0, checks=0;
  const wc=new EventEmitter();
  Object.assign(wc,{url,getURL(){return this.url;},getType:()=>"window",isDestroyed:()=>false,
    async executeJavaScript(code){
      // Check every generated snippet for valid JS grammar.
      new vm.Script(code);
      if(code.startsWith("Boolean(")){
        if(code.includes("isSupportedLangCode"))return ready;
        return russian[Math.min(checks++,russian.length-1)];
      }
      if(code.includes("const translations ="))dict++;
      else if(code.includes("IQHARuLayerBar"))overlay++;
      else throw new Error("Unexpected injection");
    }});
  const win={isDestroyed:()=>false,isVisible:()=>true};
  const context={__dirname:root, URL, console:{info(){}},
    require(name){
      if(name==="electron")return {app,BrowserWindow:{fromWebContents:()=>win}};
      if(name==="node:fs")return {...fs,existsSync(p){
        return p.endsWith("disabled.flag")?disabled:p.endsWith("no-layer-bar.flag")?noLayer:fs.existsSync(p);
      }};
      return require(name);
    },
    setTimeout(fn){timers.set(++seq,fn);return seq;},
    clearTimeout(id){timers.delete(id);}
  };
  vm.runInNewContext(source,context);
  app.emit("web-contents-created",{},wc);
  wc.emit("did-finish-load");
  if(navigate){wc.url="https://pro.easyeda.com/editor";wc.emit("did-start-navigation",{},wc.url,false,true);}
  let guard=0;
  while(timers.size){
    const [id,fn]=timers.entries().next().value;
    timers.delete(id);await fn();
    assert(++guard<45,"bounded attempts");
  }
  return [dict,overlay];
}

(async()=>{
  assert.deepEqual(await scenario(),[1,1]);
  assert.deepEqual(await scenario({url:"https://pro.easyeda.com/editor"}),[0,0]);
  assert.deepEqual(await scenario({url:"https://client.evil.test/editor"}),[0,0]);
  assert.deepEqual(await scenario({url:"https://client/editor-other"}),[0,0]);
  assert.deepEqual(await scenario({disabled:true}),[0,0]);
  assert.deepEqual(await scenario({noLayer:true}),[1,0]);
  assert.deepEqual(await scenario({ready:false}),[0,0]);
  assert.deepEqual(await scenario({russian:[false,true]}),[2,1]);
  assert.deepEqual(await scenario({russian:[false]}),[2,0]);
  assert.deepEqual(await scenario({navigate:true}),[0,0]);
  console.log("10/10 simulated startup cases passed.");
})().catch(err=>{console.error(err);process.exitCode=1;});
