import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {route} from '../assets/gardena/route-data.mjs';
import {gardenaJoinedRoad,gardenaElevationAtStation} from '../assets/gardena/road-spline.mjs';
import {standaloneLibraryRoute} from '../assets/route-library-data.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';

test('Gardena catalogue matches the actual joined runtime station profile',()=>{
 const road=route.road, joined=gardenaJoinedRoad(THREE,road.map(p=>new THREE.Vector3(...p)));
 const approximate=standaloneLibraryRoute({id:'gardena',distanceMeters:joined.length,road});
 const nativeElevation=s=>{const row=joined.atRow(s),i=Math.floor(row),j=Math.min(joined.points.length-1,i+1);return joined.points[i].y+(joined.points[j].y-joined.points[i].y)*(row-i);};
 const actual=standaloneLibraryRoute({id:'gardena',distanceMeters:joined.length,road,sampleElevation:s=>gardenaElevationAtStation(joined,s)});
 assert.ok(approximate.profile.some(p=>Math.abs(p.elevation-nativeElevation(p.distance))>.25),'regression fixture contains genuine station mismatch');
 assert.ok(actual.profile.every(p=>Math.abs(p.elevation-nativeElevation(p.distance))<1e-8));
 assert.ok(actual.profile.every(p=>{const lo=Math.max(0,p.distance-50),hi=Math.min(joined.length,p.distance+50);return Math.abs(p.grade-100*(nativeElevation(hi)-nativeElevation(lo))/(hi-lo))<1e-8;}));
 assert.equal(actual.distanceMeters,10637.741803880272);
});
test('route picker obtains exact public Gardena spline elevation callback without enabling incomplete routes',()=>{
 const h=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
 assert.match(h,/const gardenaJoined\s*=\s*gardenaGeometry\.gardenaJoinedRoad/);
 assert.match(h,/sampleElevation:s=>gardenaGeometry\.gardenaElevationAtStation\(gardenaJoined,s\)/);
 assert.match(h,/const french=QA_SECTIONS\?/);
});
