"use strict";
/* IQHA EasyEDA Russian Language Pack 0.4.0-alpha. Electron main-process
 * bootstrap. No debug port, no network fetches, no security settings changes.
 * Exact local editor URL only, visible browser windows only.
 */
const fs = require("node:fs");
const path = require("node:path");
const {app, BrowserWindow} = require("electron");
const ROOT = __dirname;
const disabled = () => fs.existsSync(path.join(ROOT,"disabled.flag"));
const noLayer = () => fs.existsSync(path.join(ROOT,"no-layer-bar.flag"));
const allowed = value => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname === "client" &&
      !u.port && !u.username && !u.password && u.pathname === "/editor";
  } catch { return false; }
};
const guard = 'location.protocol==="https:"&&location.hostname==="client"&&!location.port&&location.pathname==="/editor"';
const state = new WeakMap();
function report(...args) { console.info("[IQHA RU Loader]", ...args); }
function getScript(file) { return fs.readFileSync(path.join(ROOT,file),"utf8"); }
function eligible(wc) {
  try {
    const win=BrowserWindow.fromWebContents(wc);
    return !disabled() && !wc.isDestroyed() && wc.getType()==="window" &&
      !!win && !win.isDestroyed() && win.isVisible() && allowed(wc.getURL());
  } catch { return false; }
}
const readiness = 'Boolean('+guard+'&&document.readyState==="complete"&&globalThis.Locale&&typeof Locale.ext==="function"&&typeof Locale.load==="function"&&typeof Locale.isSupportedLangCode==="function"&&Locale.isSupportedLangCode("ru")&&Locale._cache?.ru&&globalThis.gVars?.messageBus)';
const layerWatch = `
(() => {
  if (globalThis.IQHARuAutoLayerWatch) return;
  const sel='[data-tagitem="layerListWrapper"]';
  let known=new WeakSet(), pending=null;
  function refresh() {
    pending=null;
    if(globalThis.Locale?.curr!=="ru" || !globalThis.IQHARuLayerBar) return;
    let found=false;
    for(const node of document.querySelectorAll(sel)) {
      if(!known.has(node)){known.add(node);found=true;}
    }
    if(found) globalThis.IQHARuLayerBar.refresh();
  }
  for(const node of document.querySelectorAll(sel)) known.add(node);
  const observer=new MutationObserver(records=>{
    for(const record of records) for(const node of record.addedNodes) {
      if(node.nodeType===1&&(node.matches(sel)||node.querySelector(sel))){
        if(pending===null) pending=requestAnimationFrame(refresh);
        return;
      }
    }
  });
  observer.observe(document.body,{childList:true,subtree:true});
  globalThis.IQHARuAutoLayerWatch={stop(){
    observer.disconnect();
    if(pending!==null)cancelAnimationFrame(pending);
    delete globalThis.IQHARuAutoLayerWatch;
  }};
})();
`;
function attach(wc) {
  if (state.has(wc)) return;
  const s={generation:0,timer:null};
  state.set(wc,s);
  function invalidate() {
    s.generation++;
    if(s.timer!==null) clearTimeout(s.timer);
    s.timer=null;
  }
  function schedule() {
    invalidate();
    if(!allowed(wc.getURL()) || disabled()) return;
    const generation=s.generation;
    let attempts=0, applied=false, retried=false;
    function later(ms){if(generation===s.generation&&!wc.isDestroyed())s.timer=setTimeout(tick,ms);}
    async function tick() {
      if(generation!==s.generation||wc.isDestroyed()||disabled()) return;
      if(!allowed(wc.getURL())) return;
      if(++attempts>35){report("Editor not ready; skipped.");return;}
      if(!eligible(wc)){later(1000);return;}
      try{
        if(!await wc.executeJavaScript(readiness,false)){later(1000);return;}
        if(generation!==s.generation||!eligible(wc))return;
        if(!applied){
          await wc.executeJavaScript("if("+guard+"){\n"+getScript("dictionary.js")+"\n}",false);
          applied=true;later(2200);return;
        }
        const isRu=await wc.executeJavaScript("Boolean("+guard+'&&globalThis.Locale?.curr==="ru")',false);
        if(generation!==s.generation||!eligible(wc))return;
        if(!isRu&&!retried){
          retried=true;
          await wc.executeJavaScript("if("+guard+"){\n"+getScript("dictionary.js")+"\n}",false);
          later(2200);return;
        }
        if(!isRu){report("Russian did not remain active; no further retries.");return;}
        if(!noLayer()){
          await wc.executeJavaScript("if("+guard+"){\n"+getScript("layer-bar.js")+"\n"+layerWatch+"\n}",false);
        }
        report("Russian loaded in local editor.");
      }catch(e){report("Skipped after loader error:",String(e).slice(0,200));}
    }
    later(3500);
  }
  wc.on("did-finish-load",schedule);
  wc.on("did-start-navigation",(_e,_url,isInPlace,isMainFrame)=>{
    if(isMainFrame&&!isInPlace) invalidate();
  });
  wc.once("destroyed",invalidate);
}
if (!disabled()) app.on("web-contents-created",(_e,wc)=>attach(wc));
