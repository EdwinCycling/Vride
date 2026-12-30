import {HERRIOT_BOUNDS as BOUNDS} from './james-herriot-terrain.mjs';

// The fine embankment, banks and lots all share the coarse-terrain mask. Keep
// them together in free rides and on any fixed itinerary approaching Yorkshire.
// A conservative per-edge bounding envelope also retains unknown/new routes.
export function shouldMountHerriotTerrain(fixedCircuit,graph,{margin=6000}={}){
 if(!Number.isFinite(margin)||margin<0||!fixedCircuit?.legs?.length||!graph?.segments)return true;
 const byId=new Map(graph.segments.map(e=>[e.id,e]));
 for(const leg of fixedCircuit.legs){
  if(leg.edgeId?.startsWith('herriot-'))return true;
  const edge=byId.get(leg.edgeId),points=edge?.mapPoints;
  if(!Array.isArray(points)||points.length<2)return true;
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const p of points){if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return true;
   minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[1]);maxZ=Math.max(maxZ,p[1]);
  }
  if(minX<=BOUNDS.maxX+margin&&maxX>=BOUNDS.minX-margin&&minZ<=BOUNDS.maxZ+margin&&maxZ>=BOUNDS.minZ-margin)return true;
 }
 return false;
}

// Do not consume a shared world's capped habitat budget or deterministic
// roadside RNG for an unrelated distant fixed course. This is purely scenery;
// the graph, physical road geometry, catalogue and every free/near route stay.
export function herriotScenerySegments(segments,demand){
 return demand?segments:segments.filter(e=>!e.id?.startsWith('herriot-'));
}
// Modern Tour slogans belong on contemporary roads, not the 1940 district.
export const allowModernTourMark=segment=>!segment.id?.startsWith('herriot-');
