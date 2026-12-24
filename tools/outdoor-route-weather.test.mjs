import test from 'node:test';
import assert from 'node:assert/strict';
import {routeBearingDegrees,projectWind,compileOutdoorRoute,createStartWindows,forecastCheckpoints,evaluateForecastWindow,rankForecastWindows} from '../assets/outdoor-route-weather.mjs';
const nearly=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const t='2026-12-01T23:30:00+01:00';
const route=compileOutdoorRoute([[0,0],[0.02,0],[0.02,0.02]],{speedKmh:25});
const windows=createStartWindows({targetStart:t,beforeMinutes:60,afterMinutes:90,stepMinutes:30});
const forecast=(point,overrides={})=>({checkpointId:point.id,validAt:point.at,sourceKind:'forecast',model:'synthetic-model',issuedAt:'2026-12-01T06:00:00Z',temperatureC:15,windSpeedKmh:20,windFromDeg:270,rainProbabilityPct:10,lightState:'day',...overrides});
test('meteorological wind FROM compass, signed head/tail and cross sides; reverse swaps sign',()=>{
 nearly(routeBearingDegrees([0,0],[0.01,0]),90);
 nearly(routeBearingDegrees([179.9,0],[-179.9,0]),90);
 nearly(projectWind(20,90,90).tailwindKmh,-20);
 nearly(projectWind(20,90,270).tailwindKmh,20);
 nearly(projectWind(20,90,0).crosswindRightKmh,-20); // east wind blows toward rider's left when heading north
 nearly(projectWind(20,270,0).crosswindRightKmh,20);
 assert.equal(projectWind(0,null,0),null);
 assert.equal(projectWind(null,0,90),null);
 assert.throws(()=>routeBearingDegrees([181,0],[0,0]));
});
test('geometry preserves edges, true distances and explicit breaks, no fake elevation',()=>{
 assert.ok(route.distanceMeters>4400&&route.distanceMeters<4500);
 assert.equal(route.segments[0].bearingDeg,90);nearly(route.segments.at(-1).bearingDeg,0);
 assert.equal(route.elevationGainMeters,null);
 assert.equal(compileOutdoorRoute([[0,0,10],[0.01,0,20],[0.01,0.01,15]],{speedKmh:25}).elevationGainMeters,10);
 assert.throws(()=>compileOutdoorRoute([[0,0],[0,0]],{speedKmh:25}));
 assert.throws(()=>compileOutdoorRoute([[0,0],[1,1]],{speedKmh:0}));
});
test('explicit timestamp preserves minutes, UTC and midnight, no host timezone fallback',()=>{
 assert.equal(windows.length,6);assert.equal(windows[2].startAt,'2026-12-01T22:30:00.000Z');assert.equal(windows.at(-1).startAt,'2026-12-02T00:00:00.000Z');
 assert.throws(()=>createStartWindows({targetStart:'2026-12-01T23:30:00',beforeMinutes:60,afterMinutes:60}));
 const w=createStartWindows({targetStart:'2026-10-25T02:30:00+02:00',beforeMinutes:0,afterMinutes:60,stepMinutes:30});
 assert.equal(w.at(-1).startAt,'2026-10-25T01:30:00.000Z');
});
test('forecast checkpoints use segment midpoint ETA and complete route end, no device/location call',()=>{
 const points=forecastCheckpoints(route,windows[2]);
 assert.equal(points.length,route.segments.length+2);assert.equal(points[0].kind,'start');assert.equal(points.at(-1).kind,'finish');
 assert.equal(points[0].at,windows[2].startAt);
 nearly(Date.parse(points.at(-1).at)-Date.parse(points[0].at),route.durationSeconds*1000,1.1);
 assert.ok(points[1].distanceMeters>0&&points[1].distanceMeters<route.distanceMeters);
});
test('forecast wind along route is duration weighted; actual station input refused',()=>{
 const pts=forecastCheckpoints(route,windows[2]);
 const result=evaluateForecastWindow({route,window:windows[2],forecasts:pts.map(p=>forecast(p))});
 assert.equal(result.status,'complete');nearly(result.averageTailwindKmh,10,1e-5);nearly(result.averageCrosswindKmh,10,1e-5);
 assert.equal(result.daylight.start,'day');assert.equal(result.score,10);
 const wrong=pts.map(p=>forecast(p,{sourceKind:'station-observation'}));
 assert.equal(evaluateForecastWindow({route,window:windows[2],forecasts:wrong}).score,null);
});
test('missing forecast remains unknown and cannot win start-time ranking; zero valid',()=>{
 const pts=forecastCheckpoints(route,windows[2]);
 const incomplete=evaluateForecastWindow({route,window:windows[2],forecasts:pts.slice(1).map(p=>forecast(p))});
 assert.equal(incomplete.score,null);assert.equal(incomplete.daylight.start,null);
 const known=evaluateForecastWindow({route,window:windows[1],forecasts:forecastCheckpoints(route,windows[1]).map(p=>forecast(p,{windSpeedKmh:0,windFromDeg:0,rainProbabilityPct:0,temperatureC:0}))});
 assert.equal(known.status,'complete');assert.equal(known.averageTailwindKmh,0);assert.equal(known.averageTemperatureC,0);assert.ok(known.score<10);
 assert.equal(rankForecastWindows([incomplete,known])[0].score,known.score);
});
test('forecast timestamp must match checkpoint, duplicated/mixed provenance not ranked',()=>{
 const pts=forecastCheckpoints(route,windows[2]),rows=pts.map(p=>forecast(p));
 assert.equal(evaluateForecastWindow({route,window:windows[2],forecasts:[...rows,rows[0]]}).score,null);
 assert.equal(evaluateForecastWindow({route,window:windows[2],forecasts:rows.map((r,i)=>i===1?{...r,validAt:'2026-12-01T00:00:00Z'}:r)}).score,null);
 assert.equal(evaluateForecastWindow({route,window:windows[2],forecasts:rows.map((r,i)=>i===1?{...r,model:'other'}:r)}).score,null);
});
test('rank penalties transparent: rain, wind, dark; preferences and margins validated',()=>{
 const pts=forecastCheckpoints(route,windows[2]);
 const bad=evaluateForecastWindow({route,window:windows[2],forecasts:pts.map(p=>forecast(p,{rainProbabilityPct:60,windSpeedKmh:50,lightState:'dark'}))});
 assert.equal(bad.score,1);assert.ok(bad.penalties.some(p=>p.kind==='rain'));assert.ok(bad.penalties.some(p=>p.kind==='dark'));
 assert.throws(()=>evaluateForecastWindow({route,window:windows[2],forecasts:[],preferences:{windLimitKmh:-1}}));
 assert.throws(()=>createStartWindows({targetStart:t,beforeMinutes:-1,afterMinutes:0}));
});

test('wind strategy first/second halves use signed, duration-weighted opposing wind',()=>{
 const pts=forecastCheckpoints(route,windows[2]);
 const result=evaluateForecastWindow({route,window:windows[2],forecasts:pts.map(p=>forecast(p))});
 nearly(result.windFirstHalfHeadwindKmh,-20,1e-5);nearly(result.windSecondHalfHeadwindKmh,0,1e-5);
 nearly(result.windAverageCrosswindKmh,10,1e-5);
});
