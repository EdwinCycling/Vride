// Run the real terrain builder headlessly. No network, DB, WebGL or trainer.
// node tools/audit-world-roadbed.mjs [checkout] [report.json] [brief]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeRoadSamples, makeRoadIndex, fitRoadbed, auditRoadbed } from '../assets/world-roadbed.js';

const current = fileURLToPath(new URL('../', import.meta.url));
const root = path.resolve(process.argv[2] || current);
const output = process.argv[3];
const brief = process.argv[4] === 'brief';
const habitats = process.argv[4] === 'habitats';
const page = fs.readFileSync(path.join(root, 'ride.html'), 'utf8');
const load = name => import(pathToFileURL(path.join(root, 'assets', name + '.js')).href);
const { WORLD_MAP_GRAPH } = await load('world-map-graph');
const { buildWorldRouteGeometry } = await load('world-route-geometry');
const { createElevationProfileSampler } = await load('world-route-runtime');
const { createWorldCoastline } = await load('world-coast');
const { trailTerrainHeight } = await load('world-scenery');
const { fitRouteGround, buildRoadGroundFitSamples, clearMountainRoad } = await load('world-mountain-terrain');
const { WORLD_CIRCUITS, compileWorldCircuit } = await load('world-circuits');
const { compileAllWorldTimeTrials } = await load('world-time-trials');
const { graphicsProfile } = await load('graphics-settings');
const after = page.includes('world-roadbed.js');
const { createFarmTerrain, landscapeZoneWeight } = after ? await load('world-landscape-art') : {};
const { createHabitatRelief } = page.includes('world-habitat-relief.js') ? await load('world-habitat-relief') : {};

function section(start, end) {
  const a = page.indexOf(start), b = page.indexOf(end, a + start.length);
  if (a < 0 || b <= a) throw Error('Terrain source changed: could not locate ' + start + ' … ' + end);
  return page.slice(a, b);
}
const graph = buildWorldRouteGeometry(WORLD_MAP_GRAPH), samplers = new WeakMap();
const elevation = (profile, meters) => {
  if (!samplers.has(profile)) samplers.set(profile, createElevationProfileSampler(profile));
  return samplers.get(profile)(meters);
};
const harmonize = page.match(/function harmonizeWorldRouteElevations\(graph\) \{[\s\S]*?\n\}/);
if (!harmonize) throw Error('Cannot locate profile harmonisation');
new Function('graph', harmonize[0] + ';harmonizeWorldRouteElevations(graph);')(graph);
if (after) {
  const { createSharedRoadCorridor, sharedRoadOptionsFor } = await load('road-corridor');
  for (const leg of graph.segments.filter(s => s.kind === 'gpx-route')) {
    const corridor = createSharedRoadCorridor(leg.mapPoints, r => elevation(leg.elevationProfile, r * leg.lengthMeters), sharedRoadOptionsFor?.(leg));
    if (corridor.ranges.length) leg.sharedRoad = corridor;
  }
}
if(page.includes('applyWorldConnectorDetours'))(await load('world-connector-detours')).applyWorldConnectorDetours(graph);
if (page.includes('connectPienzaRoadSurface')) {
  const {connectPienzaRoadSurface,connectBorderlandsRoadSurface}=await load('ride-surface');
  connectPienzaRoadSurface(graph.segments,elevation);
  connectBorderlandsRoadSurface(graph.segments,elevation);
  if(page.includes('connectWorldCrossingHeights'))(await load('world-crossing-heights')).connectWorldCrossingHeights(graph.segments,elevation);
  if(page.includes('connectStreetFanLevels'))(await load('world-junctions')).connectStreetFanLevels(graph,elevation);
}
const byId = new Map(graph.segments.map(leg => [leg.id, leg]));
// Identical survey stations, checked against each revision's own rendered centre and edges.
const probes = makeRoadSamples(graph.segments.map(leg => ({...leg, sharedRoad:null})), elevation, 2.6,
  (leg, ratio) => {
    const original=byId.get(leg.id), position=original.sharedRoad?.sample(ratio);
    return original.surfaceElevation ? {...position,y:original.surfaceElevation(ratio)} : position;
  });
let terrainSamples = makeRoadSamples(graph.segments, elevation);
if (!after) {
  terrainSamples = [];
  new Function('worldRouteSamples', 'worldRouteGraph', 'heightAt',
    section('  for (const segment of worldRouteGraph.segments) {\n    const cumulative = [0];', '  const routeParam =')
  )(terrainSamples, graph, elevation);
}
const deps = { worldRouteSamples:terrainSamples, worldRouteGraph:graph, worldElevationSamplers:samplers,
  createWorldCoastline, createFarmTerrain, createHabitatRelief, landscapeZoneWeight, trailTerrainHeight, makeRoadIndex, fitRouteGround,
  buildRoadGroundFitSamples, clearMountainRoad, fitRoadbed, auditRoadbed };
const make = Object.getPrototypeOf(async () => {}).constructor;
const model = await new make(...Object.keys(deps), `
  const P=[],T=[],WORLD_ROUTE=true,TRACK_ROUTE=false,XMAS=false,real=null,sceneQuality=.5,localTestParams=null;
  const activeGraphicsProfile={terrainDensity:${graphicsProfile(35).terrainDensity}},reportBootProgress=()=>{},yieldBoot=()=>{};
  ${section('const hash =','const canvas2d')}
  ${section('const CELL =','const sceneCores =')}
  ${section('const worldRouteExtent =','const tIdx =')}
  return { TS,TG, nearRoad, pinePondContains, surface(H) { ${section('function meshH(x, z)','if (WORLD_ROUTE) {\n  // Sparse points')} return meshH; },prepare(itinerary) {
    return ((H,tPos)=>{const selectedWorldItinerary=()=>itinerary;
      ${section('if (WORLD_ROUTE) {\n  // Sparse points', after ? 'worldRenderedGround =' : 'const tGeo =')}
      return H; })(H.slice(),new Float32Array(H.length*3));
  }};
`)(...Object.values(deps));
const courses = WORLD_CIRCUITS.map(c => compileWorldCircuit(graph,c)).concat(compileAllWorldTimeTrials(graph));
const first = courses.find(c => c.id === 'tuesday-group-ride-flanders');
const runs = brief ? [first, null] : [first, ...courses.filter(c => c !== first), null];
const report = { mode:after ? 'candidate' : 'baseline', detail:35, grid:model.TG, size:model.TS,
  sampleCount:terrainSamples.length, entries:[] };
const habitatCache=new Map();
const plan=habitats?(await load('landscape-habitats')).planHabitatStations:null;
if(habitats)report.habitats={totalLayouts:0,minClearance:Infinity,collisions:0};
const cache = new Map();
for (const course of runs) {
  const legs = course ? new Set(course.legs.map(l => l.edgeId)) : new Set(graph.segments.map(s => s.id));
  const key = [...legs].sort().join();
  if (!cache.has(key)) {
    const heights=model.prepare(course);
    cache.set(key, auditRoadbed({ heights, gridSize:model.TG, worldSize:model.TS,
      samples:probes.filter(p => legs.has(p.segmentId)) }));
    if(habitats) {
      const spots=plan({segments:graph.segments,nearRoad:model.nearRoad,groundHeight:model.surface(heights),water:(x,z)=>model.pinePondContains(x,z,2)});
      let min=Infinity,collisions=0;
      for(const p of spots){const d=model.nearRoad(p.x,p.z,48)?.d??Infinity;
        min=Math.min(min,d-p.radius);if(d-p.radius<5.2-1e-8)collisions++;}
      habitatCache.set(key,{checked:spots.length,minClearance:min,collisions,biomes:[...new Set(spots.map(p=>p.biome))]});
      report.habitats.totalLayouts++;report.habitats.collisions+=collisions;
      report.habitats.minClearance=Math.min(report.habitats.minClearance,min);
    }
  }
  const rows = cache.get(key);
  const entry = { id:course?.id || 'free-ride-network', km:(course?.distanceMeters || 0)/1000,
    checks:rows.reduce((n,r) => n+r.samples,0), minClearance:rows.length ? Math.min(...rows.map(r => r.minClearance)) : null,
    belowRoad:rows.reduce((n,r) => n+r.belowRoad,0), insufficientClearance:rows.reduce((n,r) => n+r.intrusions,0),
    segments:rows };
  if(habitats)entry.habitats=habitatCache.get(key);
  report.entries.push(entry);
  console.log(entry.id, entry.checks, 'probes,', entry.belowRoad, 'intrusions, min', entry.minClearance?.toFixed(3) ?? 'n/a');
}
if (output) fs.writeFileSync(output, JSON.stringify(report,null,2));
