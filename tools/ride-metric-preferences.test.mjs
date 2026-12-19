
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRideEnergy, updateRideEnergy,estimateRideKcal,rideHourRate,rideDisplayFormat} from '../assets/ride-metric-preferences.js';
test('Measured work includes valid coasting, excludes stale gaps and retains work without HR',()=>{
 const e=createRideEnergy();
 for(let i=0;i<900;i++)updateRideEnergy(e,i<600?200:0,i<450?140:null,1,[120,150]);
 assert.ok(Math.abs(e.workKj-120)<1e-8);
 assert.equal(e.covered,900);assert.equal(e.paired,450);
 assert.ok(Math.abs(rideHourRate(e.workKj,900,e.covered)-480)<1e-8);
 assert.ok(Math.abs(estimateRideKcal(e.workKj)-119.5)<.2);
 updateRideEnergy(e,200,130,60,[120,150]);updateRideEnergy(e,null,130,1,[120,150]);
 assert.equal(e.covered,900);assert.equal(rideHourRate(e.workKj,1200,e.covered),null);
 assert.equal(estimateRideKcal(null),null);
});
test('date, decimal choice and display-only US conversions are independent',()=>{
 const d=rideDisplayFormat({rideDateFormat:'dmy',rideDecimalFormat:'point',rideUnitFormat:'us'},'nl');
 assert.equal(d.date(new Date(2026,11,19,7,30),true),'19-12-2026 07:30');
 assert.equal(d.withUnit(10,'km',1),'6.2 mi');
 assert.equal(d.withUnit(10,'km/h',1),'6.2 mph');
 assert.equal(d.withUnit(100,'m',0),'328 ft');
 assert.equal(rideDisplayFormat({rideDecimalFormat:'comma'},'en').withUnit(3.2,'km',1),'3,2 km');
});
