import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
const script=readFileSync(new URL("../i18n.js",import.meta.url),"utf8");
async function setup(){
 let compiled=0;
 const source={en:{"Via de kustweg.":"Via the coastal road."},nl:{"Start ride":"Start rit","Power: {power} W":"Vermogen: {power} W","Hello {name} ({who})":"Hoi {name} ({who})"},de:{"Power: {power} W":"Leistung: {power} W"}};
 const win={},document={cookie:"icsa_language=nl",documentElement:{},querySelectorAll:()=>[],addEventListener(){},dispatchEvent(){}};
 runInNewContext(script,{window:win,document,location:{protocol:"http:"},CustomEvent:class{},MutationObserver:class{observe(){}},fetch:async()=>({ok:true,json:async()=>source}),RegExp:function(...args){compiled++;return new RegExp(...args);}});
 await new Promise(resolve=>setImmediate(resolve));
 return {i18n:win.ICSA_I18N,compiled:()=>compiled};
}
test("dynamic template patterns are reused and translations stay equivalent",async()=>{
 const {i18n,compiled}=await setup();
 assert.equal(i18n.t("Start ride"),"Start rit");
 assert.equal(i18n.t("Power: 165 W"),"Vermogen: 165 W");
 const warmed=compiled();
 for(let w=166;w<190;w++)assert.equal(i18n.t("Power: "+w+" W"),"Vermogen: "+w+" W");
 assert.equal(i18n.t("Hello Ada (Pienza)"),"Hoi Ada (Pienza)");
 assert.equal(i18n.t("No known match"),"No known match");
 assert.equal(compiled(),warmed);
 assert.equal(i18n.t("Power: {power} W",{power:196}),"Vermogen: 196 W");
 i18n.setLanguage("de",{persist:false});assert.equal(i18n.t("Power: 181 W"),"Leistung: 181 W");
 i18n.setLanguage("en",{persist:false});assert.equal(i18n.t("Power: {power} W",{power:177}),"Power: 177 W");
 assert.equal(i18n.t("Via de kustweg."),"Via the coastal road.");
 assert.equal(i18n.t("Unknown source"),"Unknown source");
});
