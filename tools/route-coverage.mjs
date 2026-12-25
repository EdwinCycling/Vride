// Fixed, startable public routes only. Preview source maps and free riding
// have no fixed finish and are deliberately excluded from the matrix.
import {readFile} from 'node:fs/promises';
import {WORLD_MAP_GRAPH as graph} from '../assets/world-map-graph.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {worldLibraryRoutes,standaloneLibraryRoute} from '../assets/route-library-data.mjs';
import {summarizeWorldCircuit as summarize} from '../assets/world-route-comparison.js';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import {loadSimulatedRouteRows} from '../assets/simulated-routes.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {route as gardena} from '../assets/gardena/route-data.mjs';
import {gardenaJoinedRoad,gardenaElevationAtStation} from '../assets/gardena/road-spline.mjs';

const read=async url=>JSON.parse(await readFile(url,'utf8'));
const sources=(await Promise.all(['coast','sellaronda','france'].map(async id=>validateBetaPackage(
 await read(new URL('../assets/beta-route-packages/'+id+'/manifest.json',import.meta.url)),id).routes))).flat();
const simulated=await loadSimulatedRouteRows(sources,{fetcher:async url=>({ok:true,json:()=>read(url)})});
const joined=gardenaJoinedRoad(THREE,gardena.road.map(p=>new THREE.Vector3(...p)));
const standalone=standaloneLibraryRoute({id:'gardena',name:'Corvara naar Passo Gardena',distanceMeters:joined.length,
 road:gardena.road,sampleElevation:s=>gardenaElevationAtStation(joined,s)});
const rows=[...worldLibraryRoutes({graph,definitions:WORLD_CIRCUITS,compile:compileWorldCircuit,summarize}),
 ...worldLibraryRoutes({graph,definitions:WORLD_TIME_TRIALS,compile:compileWorldTimeTrial,summarize}),...simulated,standalone]
 .filter(r=>r.startable!==false&&Number.isFinite(r.distanceMeters)&&Number.isFinite(r.ascentMeters));
const distance=[0,5,10,20,40,80,150,Infinity],ascent=[0,100,300,600,1000,2000,Infinity];
const bin=(value,bounds)=>bounds.findIndex((lower,i)=>i<bounds.length-1&&value>=lower&&value<bounds[i+1]);
const matrix=Array.from({length:distance.length-1},()=>Array(ascent.length-1).fill(0));
for(const r of rows)matrix[bin(r.distanceMeters/1000,distance)][bin(r.ascentMeters,ascent)]++;
console.log('Vaste berijdbare routes, inclusief richtingen: '+rows.length);
console.log('| Afstand (km) | 0–99 m | 100–299 m | 300–599 m | 600–999 m | 1.000–1.999 m | 2.000+ m |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for(let i=0;i<matrix.length;i++)console.log('| '+distance[i]+'–'+(Number.isFinite(distance[i+1])?distance[i+1]:'meer')+' | '+matrix[i].join(' | ')+' |');
