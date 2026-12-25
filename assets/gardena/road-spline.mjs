export function gardenaJoinedRoad(THREE,ctrl){
 const split=568, V=THREE.Vector3;
 const curves=[ctrl.slice(0,split),ctrl.slice(split-1)].map(p=>{
   const c=new THREE.CatmullRomCurve3(p,false,'centripetal');c.arcLengthDivisions=Math.max(4000,p.length*12);return c;
 });
 const [baseLen,extendLen]=curves.map(c=>c.getLength()),lens=[baseLen,extendLen];
 const steps=lens.map(l=>Math.max(1,Math.floor(l/1.5)-1));
 const points=curves[0].getSpacedPoints(steps[0]).concat(curves[1].getSpacedPoints(steps[1]).slice(1));
 const N=points.length;
 const tangents=points.map((_,i)=>new V().subVectors(points[Math.min(N-1,i+1)],points[Math.max(0,i-1)]).normalize());
 const baseLast=steps[0];
 tangents[baseLast].subVectors(points[baseLast],points[baseLast-1]).normalize();
 const rights=tangents.map(t=>new V(-t.z,0,t.x).normalize());
 const atRow=s=>s<=baseLen?Math.max(0,Math.min(steps[0],s/baseLen*steps[0])):steps[0]+Math.min(steps[1],(s-baseLen)/extendLen*steps[1]);
 return {points,tangents,rights,atRow,length:baseLen+extendLen,baseLen,baseRows:steps[0]+1};
}

// The ride samples the joined road by this exact station-to-row mapping.
export function gardenaElevationAtStation(joined,station){
 const row=joined.atRow(Math.max(0,Math.min(joined.length,station))),i=Math.floor(row),j=Math.min(joined.points.length-1,i+1);
 return joined.points[i].y+(joined.points[j].y-joined.points[i].y)*(row-i);
}
