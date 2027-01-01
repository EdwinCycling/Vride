import {readFile,writeFile} from 'node:fs/promises';
import {loadSimulatedRoute} from '../assets/simulated-routes.mjs';
import {SIMULATED_EXTRA_ROUTES,simulatedClimbParts} from '../assets/simulated-route-catalogue.mjs';
const root=new URL('../assets/simulated-routes/',import.meta.url);
const read=async url=>JSON.parse(await readFile(url,'utf8'));
const parsed=new Map();
const fetcher=async url=>({ok:true,json:async()=>{if(!parsed.has(url.href))parsed.set(url.href,await read(url));return parsed.get(url.href);}});
export async function buildSimulatedClimbCatalogue(){
 const index=await read(new URL('index.json',root)),routes={};
 for(const {id} of [...index.routes,...SIMULATED_EXTRA_ROUTES,...simulatedClimbParts(index)]){
  const real=await loadSimulatedRoute(id,{fetcher});
  const climbs=[...real.climbs,...real.profileClimbs].sort((a,b)=>a.startMeters-b.startMeters);
  routes[id]={distanceMeters:real.simulation.distanceMeters,climbs:climbs.map(c=>({id:c.id,name:c.name,direction:c.direction,start:c.startMeters,end:c.summitMeters,lengthMeters:c.lengthMeters,ascentMeters:c.ascentMeters,category:c.category,categoryStatus:c.categoryStatus,sourceKind:c.sourceKind,profileKey:c.profileKey}))};
 }
 return {schema:'vride.simulated-climb-catalogue.v1',routes};
}
const catalogue=await buildSimulatedClimbCatalogue();
const data=JSON.stringify(catalogue)+'\n';
const target=new URL('climbs.json',root);
// The exact loader is deterministic on a given runtime. Permit a sub-micrometre
// difference of floating point station arithmetic across Windows/Linux V8 builds;
// all labels, profiles, gate identities, statuses and categories must match exactly.
function equivalent(a,b,key=''){
 if(typeof a==='number'&&typeof b==='number'&&['start','end','lengthMeters'].includes(key))return Math.abs(a-b)<=1e-6;
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equivalent(a[k],b[k],k));
}
if(process.argv.includes('--check')){
 if(!equivalent(await read(target),catalogue))throw Error('Virtual climb catalogue is stale; regenerate with node tools/build-simulated-route-climbs.mjs');
}else if(process.argv.includes('--repair-marmotte-only')){
 // A targeted SIM correction must not rewrite unrelated gate fingerprints or
 // platform-specific floating-point display stations. Refuse any other change.
 const affected=new Set(['sim-marmotte-glandon','sim-reverse-marmotte-glandon','sim-combo-marmotte-glandon-huez','sim-combo-marmotte-glandon-huez-return']);
 const prior=await read(target);if(prior.schema!==catalogue.schema||Object.keys(prior.routes).length!==Object.keys(catalogue.routes).length)throw Error('Climb catalogue structure changed');
 for(const [id,row] of Object.entries(catalogue.routes)){
  if(affected.has(id)){if(!prior.routes[id])throw Error('Missing prior route '+id);prior.routes[id]=row;}
  else if(!equivalent(prior.routes[id],row))throw Error('Unrelated climb change '+id);
 }
 await writeFile(target,JSON.stringify(prior)+'\n');
}else await writeFile(target,data);
console.log(`${Object.keys(catalogue.routes).length} routes, ${Object.values(catalogue.routes).filter(r=>r.climbs.length).length} with climbs, ${Object.values(catalogue.routes).reduce((n,r)=>n+r.climbs.length,0)} gates, ${Buffer.byteLength(data)} bytes`);
