import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {WORLD_CIRCUITS,compileWorldCircuit} from '../assets/world-circuits.js';
import {WORLD_TIME_TRIALS,compileWorldTimeTrial,withWorldMountainSlice} from '../assets/world-time-trials.js';
import {harmonizeWorldRouteElevations} from '../assets/world-elevation-harmonize.mjs';
import {hillGateMode,hillGateRenderedGraph} from '../assets/hill-gate-graph-provider.mjs';
import {pineTrailheadMode,createPineTrailheadRoundabout} from '../assets/pine-trailhead-roundabout.mjs';
import {isWindyBayNamed} from '../assets/windy-bay-mode.mjs';
import {preparePublicWindyBay} from '../assets/windy-bay-graph-provider.mjs';
import {worldClimbCoverage} from '../assets/terrain-climb-detection.mjs';
import {loadSimulatedRouteRows} from '../assets/simulated-routes.mjs';
import {validateBetaPackage} from '../assets/beta-route-preview.mjs';
import * as THREE from '../assets/vendor/three/0.160.0/build/three.module.js';
import {route as gardenaRoute} from '../assets/gardena/route-data.mjs';
import {gardenaJoinedRoad} from '../assets/gardena/road-spline.mjs';
import {WORLD_TUESDAY_LOOP} from '../assets/world-tuesday-loop.js';
import {profileClimbsFromStations,rowElevationSampler} from '../assets/profile-climb-rises.mjs';

export function publicClimbGraph(){
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
 harmonizeWorldRouteElevations(graph);
 const hill=hillGateMode(false,null).active;
 let rendered=hillGateRenderedGraph(graph,hill);
 if(pineTrailheadMode(false,null,hill).active)rendered=createPineTrailheadRoundabout(rendered);
 return rendered;
}
const read=async url=>JSON.parse(await readFile(url,'utf8'));
export async function standaloneClimbAudit(){
 const ctrl=gardenaRoute.road.map(p=>new THREE.Vector3(...p)),joined=gardenaJoinedRoad(THREE,ctrl);
 const gardenaElevation=rowElevationSampler(joined.points,joined.atRow);
 // The legacy Tuesday ride builds its ribbon from five-metre source rows.
 const source=WORLD_TUESDAY_LOOP.points,base=WORLD_TUESDAY_LOOP.virtualBaseElevationMeters;
 const rows=[];
 for(let i=0;i<source.length-1;i++){
  const a=source[i],b=source[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/5));
  for(let j=0;j<n;j++){const t=j/n;rows.push(new THREE.Vector3(a[0]+(b[0]-a[0])*t,base+a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t));}
 }
 const end=source.at(-1);rows.push(new THREE.Vector3(end[0],base+end[1],end[2]));
 const curve=new THREE.CatmullRomCurve3(rows,true,'centripetal');curve.arcLengthDivisions=Math.max(4000,rows.length*12);
 const length=curve.getLength(),n=Math.max(2,Math.floor(length/1.5));
 const ribbon=curve.getSpacedPoints(n).slice(0,n);
 const tuesdayElevation=rowElevationSampler(ribbon,s=>((s%length)+length)%length/length*n,{loop:true});
 const context={window:{}};
 runInNewContext(await readFile(new URL('../assets/leckhampton.js',import.meta.url),'utf8'),context);
 const leck=context.window.RIDE_COURSES.leckhampton;
 const leckCurve=new THREE.CatmullRomCurve3(leck.road.map(p=>new THREE.Vector3(...p)),true,'centripetal');
 leckCurve.arcLengthDivisions=Math.max(4000,leck.road.length*12);
 const leckLength=leckCurve.getLength(),leckN=Math.max(2,Math.floor(leckLength/1.5));
 const leckRibbon=leckCurve.getSpacedPoints(leckN).slice(0,leckN);
 const leckElevation=rowElevationSampler(leckRibbon,s=>((s%leckLength)+leckLength)%leckLength/leckLength*leckN,{loop:true});
 return [
  {id:'gardena',name:'Corvara → Passo Gardena west',length:joined.length,elevationAt:gardenaElevation,named:[]},
  {id:'leckhampton',name:'Leckhampton Hill · losse rit',length:leckLength,elevationAt:leckElevation,named:[]},
  {id:'world-tuesday',name:'Mountain of Death · losse rit',length,elevationAt:tuesdayElevation,named:WORLD_TUESDAY_LOOP.climbs}
 ].map(r=>{
  const generated=profileClimbsFromStations({routeId:'standalone-'+r.id,stations:{lengthM:r.length,elevationAt:r.elevationAt},named:r.named,kind:'standalone'});
  let ascent=0,previous=r.elevationAt(0);
  for(let d=5;d<=r.length;d+=5){const y=r.elevationAt(d);ascent+=Math.max(0,y-previous);previous=y;}
  return {kind:'Losstaande rit',id:r.id,name:r.name,distance:r.length,ascent,named:r.named.length,profile:generated.length};
 });
}
export async function auditRouteClimbs(){
 const graph=publicClimbGraph(),rows=[];
 const add=(kind,id,name,distance,ascent,named,profile)=>rows.push({kind,id,name,distance,ascent,named,profile});
 for(const definition of WORLD_CIRCUITS){
  const special=isWindyBayNamed(definition.id)?preparePublicWindyBay({graph,circuit:definition}):null;
  const circuit=special?.compiled??compileWorldCircuit(graph,definition),g=special?.graph??graph;
  const plan=worldClimbCoverage(g,circuit.legs,{loop:true});
  add('Wereldlus',definition.id,definition.name,circuit.distanceMeters,circuit.ascentMeters,plan.named.length,plan.generated.length);
 }
 for(const definition of WORLD_TIME_TRIALS){
  const trial=compileWorldTimeTrial(graph,definition),g=withWorldMountainSlice({...graph,nodes:[...graph.nodes],segments:[...graph.segments]},trial);
  const plan=worldClimbCoverage(g,trial.legs);
  add('Tijdrit',definition.id,definition.name,trial.distanceMeters,trial.ascentMeters,plan.named.length,plan.generated.length);
 }
 const sources=(await Promise.all(['coast','france','sellaronda'].map(async region=>
   validateBetaPackage(await read(new URL(`../assets/beta-route-packages/${region}/manifest.json`,import.meta.url)),region).routes))).flat();
 const simulations=await loadSimulatedRouteRows(sources,{fetcher:async url=>({ok:true,json:()=>read(url)})});
 for(const r of simulations)add('Simulatie',r.id,r.name,r.distanceMeters,r.ascentMeters,
   r.climbs.filter(c=>c.sourceKind!=='terrain-profile').length,r.climbs.filter(c=>c.sourceKind==='terrain-profile').length);
 rows.push(...await standaloneClimbAudit());
 return rows;
}
export function formatClimbAudit(rows){
 const escape=s=>String(s).replaceAll('|','\\|');
 const lines=['# Klimdekking van de ingebouwde routes','',
  'Gegenereerd met `node tools/audit-route-climbs.mjs`. Afstanden en hoogtemeters komen uit de routeprofielen. ' +
  'De kolommen tellen bestaande poorten en aanvullende profielklimmen. Een nul betekent dat het profiel geen klim boven de ingestelde criteria bevat. ' +
  'Profielklimmen hebben geen officiële wedstrijdcategorie.','',
  'De detectie bemonstert om de 10 m. Een daling van 4 m scheidt twee klimmen. ' +
  'De criteria zijn minstens 150 m, 10 m stijging en 2,5%, of minstens 80 m, 6 m stijging en 5%. ' +
  'Bestaande poorten krijgen voorrang. Voor simulaties toont de tabel het catalogusprofiel. ' +
  'Brongecorrigeerde profielen worden bij het rijden opnieuw berekend. Eigen GPX-bestanden worden bij het laden beoordeeld als alle hoogtes aanwezig zijn.','',
  '| Soort | Route | Afstand km | Stijging m | Bestaand | Profiel |','|---|---|---:|---:|---:|---:|'];
 for(const r of rows)lines.push(`| ${r.kind} | ${escape(r.name)} (${r.id}) | ${(r.distance/1000).toFixed(1)} | ${Math.round(r.ascent)} | ${r.named} | ${r.profile} |`);
 return lines.join('\n')+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const rows=await auditRouteClimbs(),output=formatClimbAudit(rows),target=new URL('../docs/route-climb-coverage.md',import.meta.url);
 if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==output)throw Error('Klimdekking is verouderd');}
 else await writeFile(target,output);
 for(const kind of ['Wereldlus','Tijdrit','Simulatie','Losstaande rit']){
  const group=rows.filter(r=>r.kind===kind);
  console.log(`${kind}: ${group.length} routes, ${group.reduce((n,r)=>n+r.named,0)} bestaande, ${group.reduce((n,r)=>n+r.profile,0)} profielklimmen, ${group.filter(r=>!r.named&&!r.profile).length} zonder poort`);
 }
}
