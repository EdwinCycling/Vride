import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
const ride=readFileSync(new URL("../ride.html",import.meta.url),"utf8").replace(/\r\n/g,"\n");
function load(name, deps){
 const f=ride.match(new RegExp("function "+name+"\\(\\) \\{[\\s\\S]*?\\n\\}"))?.[0];
 assert.ok(f);
 return Function(...Object.keys(deps),f+";return "+name)(...Object.values(deps));
}
test("closed metrics drawer avoids recalculation; reopening shows current metric",()=>{
 const overlay={hidden:true}, values=[{dataset:{allMetric:"power"},textContent:"old"}];
 let value=42, reads=0;
 const run=load("updateAllMetrics",{$:id=>id==="allMetricsOverlay"?overlay:{querySelectorAll:s=>s==="[data-all-metric]"?values:[]},metricValue:()=>{reads++;return value;},formatMetric:(_,v)=>String(v)});
 run(); assert.equal(reads,0); assert.equal(values[0].textContent,"old");
 overlay.hidden=false;run();assert.equal(values[0].textContent,"42");
 value=43;run();assert.equal(values[0].textContent,"43");
});
test("hidden training zones skip rebuilding, visible zones show current watts",()=>{
 const hud={}, settings={showZones:false}, power={}, hr={};
 const run=load("renderZoneHud",{$:id=>({zoneHud:hud,powerZoneHud:power,hrZoneHud:hr,landing:{classList:{contains:()=>true}}})[id],settings,telemetry:{live:{power:123,heartRate:null}},zoneThresholds:()=>[100],zoneIndex:()=>-1,POWER_ZONE_DEFS:[{color:"red",name:"One",short:"Z1"},{color:"blue",name:"Two",short:"Z2"}],powerZoneRange:()=>"0-1"});
 run();assert.equal(hud.hidden,true);assert.equal(power.innerHTML,undefined);
 settings.showZones=true;run();assert.equal(hud.hidden,false);assert.match(power.innerHTML,/123 W/);
});
