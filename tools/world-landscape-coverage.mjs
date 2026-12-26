import { pathToFileURL } from 'node:url';
import { WORLD_CIRCUITS, compileWorldCircuit } from '../assets/world-circuits.js';
import { WORLD_MAP_GRAPH, WORLD_MAP_START_OPTIONS } from '../assets/world-map-graph.js';
import { WORLD_TIME_TRIALS, compileWorldTimeTrial } from '../assets/world-time-trials.js';
import { artBiome } from '../assets/world-landscape-art.js';

const graph=WORLD_MAP_GRAPH;
const edges=new Map(graph.segments.map(edge=>[edge.id,edge]));
const fractions=[.20,.50,.80];
const terrainOf=id=>artBiome(edges.get(id));
function line(type,c){
 const legs=c.profileLegs;
 return {
  type,id:c.id,name:c.name,km:+(c.distanceMeters/1000).toFixed(2),climb:Math.round(c.ascentMeters),
  biomes:[...new Set(legs.map(l=>terrainOf(l.edge.sourceEdgeId??l.edgeId)))],
  probes:legs.flatMap(l=>fractions.map(f=>{
   const offset=l.lengthMeters*f;
   return {edge:l.edge.sourceEdgeId??l.edgeId,reverse:l.reverse,routeMeters:Math.round(l.startMeters+offset),
    elevation:+l.sampleRecordedElevation(l.reverse?l.lengthMeters-offset:offset).toFixed(3)};
  }))
 };
}
export function landscapeCoverage(){
 const routes=WORLD_CIRCUITS.map(c=>line('Wereldkaart',compileWorldCircuit(graph,c,{includeProfileLegs:true})));
 const trials=WORLD_TIME_TRIALS.map(c=>line('Tijdrit',compileWorldTimeTrial(graph,c)));
 const missing=graph.segments.filter(e=>![...routes,...trials].some(r=>r.probes.some(p=>p.edge===e.id))).map(e=>({id:e.id,biome:artBiome(e)}));
 return {routes,trials,missing,starts:WORLD_MAP_START_OPTIONS.map(s=>s.id),standalone:['valley','leckhampton','surface-lab','track','live','world-tuesday','custom']};
}
const csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const out=landscapeCoverage();
 if(process.argv.includes('--csv')){
  const rows=[['Type','ID','Route','Kilometer','Klimmeters','Landschappen','Controlepunten (route in meters)','Visuele acceptatie']];
  for(const row of [...out.routes,...out.trials])rows.push([row.type,row.id,row.name,row.km,row.climb,row.biomes.join(', '),row.probes.map(p=>'m '+p.routeMeters+' '+(p.reverse?'← ':'→ ')+p.edge).join(' | '),'Per route apart aftekenen']);
  for(const id of out.starts)rows.push(['Vrij startpunt',id,'','','','','Nog per richting in beeld bekijken','Per startpunt apart aftekenen']);
  for(const {id,biome} of out.missing)rows.push(['Los wereldkaartsegment',id,'','','',biome,'Via vrij rijden controleren','Per segment apart aftekenen']);
  for(const id of out.standalone)rows.push(['Losse modus',id,'','','','','Stand-alone route; GPX en profiel met proefdata','Apart aftekenen']);
  console.log(rows.map(r=>r.map(csvCell).join(';')).join('\n'));
 } else console.log(JSON.stringify({routes:out.routes.length,trials:out.trials.length,probes:[...out.routes,...out.trials].reduce((n,r)=>n+r.probes.length,0),missing:out.missing,starts:out.starts,standalone:out.standalone},null,2));
}
