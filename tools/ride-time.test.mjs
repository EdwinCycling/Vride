import test from 'node:test';
import assert from 'node:assert/strict';
import { rideSkyClock, routeSkyLocation, approximateSky, skyBlend, formatRideClock, solarPhase } from '../assets/ride-time.js';
const loc=routeSkyLocation('stelvio-ai-climb'), at=Date.UTC(2026,2,20,11);
test('standard leaves existing environment alone; one simulated hour is a day',()=>{
 assert.equal(rideSkyClock('standard',0,at,loc),null);
 assert.deepEqual([0,900,1800,2700,3600].map(t=>formatRideClock(rideSkyClock('virtual',t,at,loc))),['15:00','21:00','03:00','09:00','15:00']);
 assert.equal(formatRideClock(rideSkyClock('virtual',-1,at,loc)),'15:00');
});
test('local clock uses region and daylight savings',()=>{
 assert.equal(formatRideClock(rideSkyClock('real',0,at,loc)),'12:00');
 assert.equal(formatRideClock(rideSkyClock('real',0,Date.UTC(2026,6,1,11),loc)),'13:00');
 assert.equal(routeSkyLocation('leckhampton').timezone,'Europe/London');
});
test('celestial position and light level vary through noon, dusk, night and dawn',()=>{
 const alt=t=>approximateSky(rideSkyClock('virtual',t,at,loc),loc);
 const a=[(12-15+24)*150,(18-15)*150,(0-15+24)*150,(6-15+24)*150,(12-15+24)*150].map(alt);
 assert.ok(a[0].sun.altitude>45&&a[2].sun.altitude<-18);
 assert.ok(a[1].sun.altitude>15&&a[3].sun.altitude<5);
 assert.ok(a.every(x=>Number.isFinite(x.moon.azimuth)&&x.moon.phase>=0&&x.moon.phase<=1));
 assert.equal(skyBlend(a[0].sun.altitude).night,0);
 assert.equal(skyBlend(a[2].sun.altitude).night,1);
 assert.ok(skyBlend(-5).night<skyBlend(-10).night);
});

test('virtual time follows early May in the Netherlands on every route',()=>{
 const sky=(hour,region=loc)=>approximateSky(rideSkyClock('virtual',(hour-15+24)%24*150,at,region),region).sun;
 assert.deepEqual(sky(6.2),sky(6.2,routeSkyLocation('sahara')));
 assert.ok(Math.abs(sky(6+13/60).altitude+.833)<.3);
 assert.ok(Math.abs(sky(21+7/60).altitude+.833)<.3);
 assert.equal(solarPhase(sky(0)),'night');
 assert.equal(solarPhase(sky(5.5)),'dawn');
 assert.equal(solarPhase(sky(12)),'day');
 assert.equal(solarPhase(sky(21.5)),'dusk');
 assert.equal(rideSkyClock('virtual',0,at,loc).utc,Date.UTC(2026,4,1,13));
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

test('always daylight stays at Dutch early-May noon on every route',()=>{
 const first=rideSkyClock('noon',0,at,loc);
 const later=rideSkyClock('noon',7200,Date.UTC(2030,0,1),routeSkyLocation('sahara'));
 assert.deepEqual(first,later);
 assert.equal(formatRideClock(later),'12:00');
 assert.deepEqual(approximateSky(first,loc),approximateSky(later,routeSkyLocation('sahara')));
 assert.equal(skyBlend(approximateSky(later,loc).sun.altitude).day,1);
});
