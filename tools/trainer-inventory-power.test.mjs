import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRidePowerSource} from '../assets/ride-power-source.mjs';

test('trainer inventory uses only fresh trainer watts while external power remains selected',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const start=html.indexOf('function updateDeviceInventory() {'),end=html.indexOf('\nfunction availableMetrics()',start);
 assert.ok(start>=0&&end>start);
 const source=createRidePowerSource(),trainer={},meter={};
 source.connect('trainer:cps',trainer,'Trainer');source.connect('meter:total',meter,'Pedals');
 source.observe('trainer:cps',trainer,187,1000);source.observe('meter:total',meter,312,3000);
 let now=3000;const elements=new Map();
 const $=id=>{if(!elements.has(id))elements.set(id,{classList:{toggle(){}},querySelector:()=>({})});return elements.get(id);};
 const context={$ ,ridePowerSources:source,performance:{now:()=>now},bike:{dev:{name:'Trainer'},point:{},tacxPoint:null},
  st:{power:312},grade:2,telemetry:{live:{},sources:{power:'Pedals'}},powerMeters:{snapshot:()=>({mode:'total',slots:{total:{saved:true,name:'Pedals',status:'connected'}}})},
  syncTrainerAutoReconnectAvailability(){},lastTrainer:()=>null,trainerButtonLabel:()=>'',rideUiText:s=>s,
  heartDevice:{},lastHeartDevice:()=>null,personalizedName:()=>'',startRideLabel:()=>'',refreshIndoorPreparationDevices(){},updateRouteContinuityNote(){},updateRouteStartPrompt(){}};
 runInNewContext(html.slice(start,end)+'\nthis.update=updateDeviceInventory;',context);
 context.update();
 const inventory=$('deviceInventory').innerHTML;
 assert.match(inventory,/Trainer[\s\S]*?power: 187 W/);
 assert.match(inventory,/Telemetry[\s\S]*?power Pedals/);
 assert.match($('trainerReadyDetail').textContent,/187 W/);
 assert.equal(source.read(now).watts,312);
 now=4000;source.observe('meter:total',meter,325,now);context.st.power=325;
 context.update();assert.match($('deviceInventory').innerHTML,/Trainer[\s\S]*?power: - W/);
 assert.doesNotMatch($('trainerReadyDetail').textContent,/187 W/);
 assert.equal(source.read(now).watts,325);
 source.observe('trainer:cps',trainer,0,now);context.update();
 assert.match($('deviceInventory').innerHTML,/Trainer[\s\S]*?power: 0 W/);
});
