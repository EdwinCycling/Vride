import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {HERRIOT_CIRCUITS} from '../assets/james-herriot-itineraries.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {sampleRideGrade} from '../assets/ride-load-transition.js';
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const ride=readFileSync(new URL('../ride.html',import.meta.url),'utf8');assert.match(ride,/st\.target = Math\.min\(900, Math\.max\(0, w\)\)/);assert.match(ride,/const WIND_MPS = \[0, 1, 3, 5, 7, 10, 12, 15\]/);assert.match(ride,/now < windState\.gustUntil \? 1\.32 : 1/);assert.match(ride,/mass:Math\.max\(40, Number\(settings\.weight\)\|\|75\)\+8/);
const g=buildWorldRouteGeometry(WORLD_MAP_GRAPH),route=compileWorldCircuit(g,HERRIOT_CIRCUITS.find(c=>c.id==='herriot-swaledale')),edges=new Map(g.segments.map(e=>[e.id,e])),p=new Map(),height=s=>{let d=Math.max(0,Math.min(route.distanceMeters-.001,s));for(const l of route.legs){const e=edges.get(l.edgeId);if(d<=e.lengthMeters){if(!p.has(e.elevationProfile))p.set(e.elevationProfile,createElevationProfileSampler(e.elevationProfile));return p.get(e.elevationProfile)(l.reverse?e.lengthMeters-d:d);}d-=e.lengthMeters;}};
let min=Infinity,minimum=[];for(let s=450;s<=9000;s+=1){const q=sampleRideGrade(height,s);if(q<min)min=q;minimum[s]=min;}
// Deliberate outer-envelope screen, not proof of a continuous reachable set:
// take start progress554.75 and speed9 simultaneously, max normal power900,
// full 19.8m/s gust throughout, ignore corner trim/rolling resistance, permit
// changing rider mass per time step and minimum grade over entire previously
// reachable path plus 10m forward/.2%-point margin. Do NOT impose speed cap.
const rows=[];for(const seconds of [77,80,82,84,86,88,90,92,94,96,98,102])for(const mode of ['supportedMassSolo','unboundedMassSolo','ignoreNegativeDrag']){let v=9,s=554.75;for(let t=0;t<seconds;t+=.05){const W=19.8,drive=900/Math.max(1,v),dragBound=v<W?.192*(W*W-v*v):mode==='ignoreNegativeDrag'?0:-.192*(v-W)**2,f=drive+dragBound,m=f>=0?48:mode==='supportedMassSolo'?258:Infinity,grade=minimum[Math.min(9000,Math.ceil(s+10))]-.2,a=-9.81*Math.sin(Math.atan(grade/100))+f/m;v=Math.max(0,v+a*.05);s+=v*.05;}rows.push({seconds,mode,upperProgress:s,speed:v});}
console.log(JSON.stringify({routeKey:route.recordKey,qualification:'conservative screening only; not mathematical certification of all continuous rider controls, grade margin sampled, no trainer/ride changes',input:{targetPower:900,tailwindMps:19.8,massMinimum:48,supportedMassMaximum:258,normalWeightsCanBeEdited:true},rows},null,2));
