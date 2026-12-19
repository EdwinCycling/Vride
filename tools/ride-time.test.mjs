import test from 'node:test';
import assert from 'node:assert/strict';
import { rideSkyClock, routeSkyLocation, approximateSky, skyBlend, formatRideClock } from '../assets/ride-time.js';
const loc=routeSkyLocation('stelvio-ai-climb'), at=Date.UTC(2026,2,20,11);
test('standard leaves existing environment alone; one simulated hour is a day',()=>{
 assert.equal(rideSkyClock('standard',0,at,loc),null);
 assert.deepEqual([0,900,1800,2700,3600].map(t=>formatRideClock(rideSkyClock('virtual',t,at,loc))),['12:00','18:00','00:00','06:00','12:00']);
 assert.equal(formatRideClock(rideSkyClock('virtual',-1,at,loc)),'12:00');
});
test('local clock uses region and daylight savings',()=>{
 assert.equal(formatRideClock(rideSkyClock('real',0,at,loc)),'12:00');
 assert.equal(formatRideClock(rideSkyClock('real',0,Date.UTC(2026,6,1,11),loc)),'13:00');
 assert.equal(routeSkyLocation('leckhampton').timezone,'Europe/London');
});
test('celestial position and light level vary through noon, dusk, night and dawn',()=>{
 const alt=t=>approximateSky(rideSkyClock('virtual',t,at,loc),loc);
 const a=[0,900,1800,2700,3600].map(alt);
 assert.ok(a[0].sun.altitude>35&&a[2].sun.altitude<-30);
 assert.ok(Math.abs(a[1].sun.altitude)<3&&Math.abs(a[3].sun.altitude)<3);
 assert.ok(a.every(x=>Number.isFinite(x.moon.azimuth)&&x.moon.phase>=0&&x.moon.phase<=1));
 assert.equal(skyBlend(a[0].sun.altitude).night,0);
 assert.equal(skyBlend(a[2].sun.altitude).night,1);
 assert.ok(skyBlend(-5).night<skyBlend(-10).night);
});

test('Dark Night is fixed across regions, dates and elapsed time and has no clock',()=>{
 const first=rideSkyClock('dark',0,at,loc), other=routeSkyLocation('sahara');
 const later=rideSkyClock('dark',5000,Date.UTC(2030,7,30),other);
 assert.deepEqual(first,later);
 assert.equal(formatRideClock(first),'');
 const a=approximateSky(first,loc);
 assert.deepEqual(a,approximateSky(later,other));
 assert.deepEqual(skyBlend(a.sun.altitude),{day:0,night:1,twilight:0,lamp:1});
 assert.ok(a.moon.altitude>0);
});
