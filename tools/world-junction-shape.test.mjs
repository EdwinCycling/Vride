import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD_MAP_GRAPH} from '../assets/world-map-graph.js';
import {buildWorldRouteGeometry} from '../assets/world-route-geometry.js';
function pointAtDistance(points, meters) {
 let left=meters; for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length>=left){const t=left/length;return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}left-=length;}return points.at(-1);
}
test('coastal junction approaches separate within a natural distance',()=>{
 const graph=buildWorldRouteGeometry(WORLD_MAP_GRAPH);
 for(const node of ['coast-start','bay-junction']){
  const paths=['coast-west','bay-to-coast-start'].map(id=>{const edge=graph.segments.find(e=>e.id===id);return edge.from===node?edge.mapPoints:[...edge.mapPoints].reverse();});
  const [a,b]=paths.map(p=>pointAtDistance(p,40));const gap=Math.hypot(a[0]-b[0],a[1]-b[1]);
  assert.ok(gap>=10,`${node}: branches only ${gap.toFixed(1)} m apart after 40 m`);
 }
});
