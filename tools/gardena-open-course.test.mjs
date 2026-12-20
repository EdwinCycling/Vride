import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {route,summary,advanceOpenCourse} from '../assets/gardena/route-data.mjs';
import {support} from '../assets/gardena/survey-support.mjs';
import {gardenaJoinedRoad} from '../assets/gardena/road-spline.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';

test('Gardena is a surveyed open route with exact retained and new lengths',()=>{
 const joined=gardenaJoinedRoad(THREE,route.road.map(p=>new THREE.Vector3(...p)));
 assert.equal(joined.baseLen,9083.200836435855);
 assert.equal(joined.length,10637.741803880272);
 assert.deepEqual(route.trackStations,[0,10600]);
 assert.equal(route.road.length,979);
 assert.equal(support.coreCount,8581);
 assert.equal(summary.displayDistance,'10.638 km');
});
test('normal movement clamps at the productive course finish and records only actual metres',()=>{
 const end=10637.741803880272;
 const noMotion=advanceOpenCourse(0,0,end);
 assert.deepEqual(noMotion,{position:0,advance:0,finished:false});
 const finish=advanceOpenCourse(end-0.2,0.3,end);
 assert.equal(finish.position,end);
 assert.ok(Math.abs(finish.advance-0.2)<1e-10);
 assert.equal(finish.finished,true);
 assert.deepEqual(advanceOpenCourse(end,1.3,end),{position:end,advance:0,finished:true});
 assert.equal(advanceOpenCourse(12,-5,end).advance,0);
});
test('the real route picker and lifecycle are used rather than a separate QA page',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(html,/data-route="gardena"/);
 assert.match(html,/if \(loadSelectedRideBeforePairing\(\)\) return;/);
 assert.match(html,/addEventListener\('click', startActivityNow\)/);
 assert.match(html,/window\.beginIcsActivity\(\);/);
 assert.match(html,/src="\/account-bootstrap\.js"/);
 assert.doesNotMatch(html,/qaAccelerated|qaAnchor|gardena-qa-do-not-save|gardena-qa-ride/);
});

test('last-kilometre and split metrics freeze W and HR at the finish without confusing zero with no signal',()=>{
 const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 const start=html.indexOf('function liveMeasuredPower('),end=html.indexOf('function metricValue(',start);
 const block=html.slice(start,end);
 const create=new Function('window','telemetry','bike','st','performance',block+'\nreturn { lastKilometerMetrics, kilometerSplitMetrics, currentKilometerSample, freeze: s=>{gardenaTerminalMetrics=s} }');
 const sample=(distanceMeters,elapsed,power)=>({distanceMeters,elapsed,power,speed:30,heartRate:134,elevation:1500});
 const window={icsaActivity:{openCourseFinished:false},icsaElapsed:()=>99};
 const telemetry={samples:[sample(0,0,180),sample(800,60,180),sample(1300,95,180)],live:{power:0,speed:0,heartRate:134,elevation:1510},wattsAt:1000};
 let now=1000;
 const metrics=create(window,telemetry,{dev:{gatt:{connected:true}}},{dist:1400},{now:()=>now});
 assert.equal(metrics.currentKilometerSample().power,0);
 now=5000;
 assert.equal(metrics.currentKilometerSample().power,null);
 assert.equal(metrics.lastKilometerMetrics().power,180);
 now=1000;
 telemetry.live.power=210;
 metrics.freeze({...metrics.currentKilometerSample(),speed:0});
 window.icsaActivity.openCourseFinished=true;
 const before=[metrics.lastKilometerMetrics(),metrics.kilometerSplitMetrics()];
 assert.ok(before.every(Boolean));
 telemetry.live.power=611; telemetry.live.heartRate=177; now=9000;
 assert.deepEqual([metrics.lastKilometerMetrics(),metrics.kilometerSplitMetrics()],before);
});
