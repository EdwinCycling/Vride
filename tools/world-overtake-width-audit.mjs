// CPU source ceiling: use the real physical WORLD layout, not a fictional lane.
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';
import {createWorldRoadLayout} from '../assets/ride-surface.js';
import {minimumRoadWidthForParallelClearance} from '../assets/landscape-objects/herriot/overtake-abort-policy.mjs';
const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH),profiles=new Map(),sampleHeight=(p,m)=>{if(!profiles.has(p))profiles.set(p,createElevationProfileSampler(p));return profiles.get(p)(m)};
const physical=graph.segments.filter(e=>!e.logicalOnly&&e.mapPoints?.length>1);
const rows=physical.map(e=>{const layout=createWorldRoadLayout(e,sampleHeight),observed=[.05,.25,.5,.75,.95].map(r=>{const x=layout.row(r);return Math.abs(x.aLane-x.bLane)});return {id:e.id,kind:e.kind,width:layout.width,observedMax:Math.max(...observed),length:e.lengthMeters,ordinary:!['track','trail','sand'].includes(e.kind)};});
const ordinary=rows.filter(q=>q.ordinary),maxOrdinary=Math.max(...ordinary.map(q=>Math.max(q.width,q.observedMax))),requiredBody=minimumRoadWidthForParallelClearance(1.75,0),requiredPassing=minimumRoadWidthForParallelClearance(1.75,1.5),evenPointWidth=2*(1.75+.45+1.5+.10);
const wide=rows.filter(q=>Math.max(q.width,q.observedMax)>=requiredBody);
const result={physicalCount:rows.length,ordinaryCount:ordinary.length,counts:rows.reduce((a,e)=>(a[e.kind]=(a[e.kind]||0)+1,a),{}),maxOrdinary,requiredBody,requiredPassing,evenPointWidth,wide,eligibleOrdinary:ordinary.filter(q=>Math.max(q.width,q.observedMax)>=requiredPassing),qualification:'width ceiling on actual current physical WORLD layouts; excludes athletic track, path, sand. A junction or terrain verge is not a continuous legal traffic lane.'};
if(process.argv.includes('--verify')){if(!rows.every(q=>Number.isFinite(q.width)&&Number.isFinite(q.observedMax)))throw Error('Missing actual physical road width');if(rows.length!==165||maxOrdinary>7+.001||maxOrdinary>=evenPointWidth||result.eligibleOrdinary.length)throw Error('World source width changed; re-audit required');}
console.log(JSON.stringify(result,null,2));
