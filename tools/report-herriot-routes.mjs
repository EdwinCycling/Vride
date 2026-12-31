import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {compileWorldCircuit} from '../assets/world-circuits.js';
import {compileWorldTimeTrial} from '../assets/world-time-trials.js';
import {HERRIOT_CIRCUITS,HERRIOT_TIME_TRIALS} from '../assets/james-herriot-itineraries.mjs';

// Recalculate after any physical graph integration. No distances are stored here.
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
const rows=[...HERRIOT_CIRCUITS.map(r=>compileWorldCircuit(graph,r)),
 ...HERRIOT_TIME_TRIALS.map(r=>compileWorldTimeTrial(graph,r))].map(r=>({
  id:r.id,meters:Number(r.distanceMeters.toFixed(3)),recordKey:r.recordKey
 }));
if(process.argv.includes('--json'))console.log(JSON.stringify(rows,null,2));else console.table(rows);
if(rows.some(r=>r.meters<15000||!r.recordKey))process.exitCode=1;
