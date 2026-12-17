/* Optional temporary visual translation for the PCB bottom bar only.
 * Exact DOM selectors inspected in pro-ui 4.1.129.7aa82386.
 * Run after main RU script with a test PCB tab open.
 * Undo: IQHARuLayerBar.stop()
 * Refresh after opening another PCB: IQHARuLayerBar.refresh()
 * No changes to layer names, project data, or React-owned text nodes.
 */
(() => {
  "use strict";
  if (globalThis.Locale?.curr !== "ru") {
    console.warn("[RU Layer Bar] Activate Russian first.");
    return;
  }
  if (globalThis.IQHARuLayerBar) {
    globalThis.IQHARuLayerBar.refresh();
    return;
  }
  const WRAP = '[data-tagitem="layerListWrapper"]';
  const ITEM = '[data-tagitem="pcblayerbar-layer-item"]';
  const TITLE = ".layer-title_cJkma";
  const ATTR = "data-iqha-ru-layer-label";
  // Stable standard numeric IDs and exact rendered English label:
  // a custom label is deliberately left alone even on a known layer.
  const labels = {
    1:["Top","Верх"],
    2:["Bottom","Низ"],
    3:["Top Silkscreen","Верх. шелк."],
    4:["Bottom Silkscreen","Ниж. шелк."],
    5:["Top Solder Mask","Верх. маска"],
    6:["Bottom Solder Mask","Ниж. маска"],
    7:["Top Paste Mask","Верх. паста"],
    8:["Bottom Paste Mask","Ниж. паста"],
    9:["Top Assembly","Верх. монтаж"],
    10:["Bottom Assembly","Ниж. монтаж"],
    11:["Board Outline","Контур платы"],
    12:["Multi","Многослойный"],
    13:["Document","Документ"],
    14:["Mechanical","Механический"],
    48:["Component Shape","Контуры"],
    49:["Component Marking","Маркировка"],
    50:["Pin Soldering","Пайка выводов"],
    51:["Pin Floating","Свободные выводы"],
    53:["Outline","Контур"],
    54:["Top","Верх"],
    55:["Bottom","Низ"],
    56:["Drill Drawing","Сверление"],
    57:["Ratline","Линии связей"],
    58:["Top Stiffener","Верх. усиление"],
    59:["Bottom Stiffener","Ниж. усиление"]
  };
  const owned = new Set();
  const style = document.createElement("style");
  style.textContent =
    ITEM+" "+TITLE+"["+ATTR+"] {font-size:0!important;}\n"+
    ITEM+" "+TITLE+"["+ATTR+"]::after {content:attr("+ATTR+");font-size:11px;}";
  document.head.appendChild(style);
  let frame = null;
  let active = true;
  function paint() {
    if (!active) return;
    for (const node of owned) {
      if (!node.isConnected || globalThis.Locale?.curr !== "ru" ||
          !node.closest(ITEM)) {
        node.removeAttribute(ATTR); owned.delete(node);
      }
    }
    if (globalThis.Locale?.curr !== "ru") return;
    for (const item of document.querySelectorAll(WRAP+" "+ITEM)) {
      const pair = labels[item.getAttribute("data-layerid")];
      const node = item.querySelector(TITLE);
      if (!node) continue;
      if (pair && node.textContent.trim() === pair[0]) {
        if (node.getAttribute(ATTR) !== pair[1]) node.setAttribute(ATTR,pair[1]);
        owned.add(node);
      } else if (owned.has(node)) {
        node.removeAttribute(ATTR); owned.delete(node);
      }
    }
  }
  function queue() {
    if (!active || frame !== null) return;
    frame=requestAnimationFrame(() => {frame=null;paint()});
  }
  const observer = new MutationObserver(queue);
  function refresh() {
    if (!active) return;
    observer.disconnect();
    const wrappers=document.querySelectorAll(WRAP);
    for(const wrap of wrappers) observer.observe(wrap,{
      childList:true,subtree:true,characterData:true,
      attributes:true,attributeFilter:["data-layerid"]
    });
    paint();
    console.info("[RU Layer Bar] wrappers:",wrappers.length,"visual labels:",owned.size);
  }
  function stop() {
    active=false;
    observer.disconnect();
    if(frame!==null) cancelAnimationFrame(frame);
    for(const node of owned) node.removeAttribute(ATTR);
    owned.clear();style.remove();
    delete globalThis.IQHARuLayerBar;
    console.info("[RU Layer Bar] Stopped. Original visual labels restored.");
  }
  globalThis.IQHARuLayerBar={refresh,stop};
  refresh();
})();
