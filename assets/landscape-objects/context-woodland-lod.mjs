// Context-only woodland LOD: outside measured route tiles, each 2 km cell keeps
// every inferred tree transform and tint. Select simplified closed 3D crown
// geometry only when entire cell lies sufficiently far from the camera.
export function contextWoodlandLod(distance,detail=85,previous='near'){
 const n=Number(detail);if(!Number.isFinite(distance)||distance<0)return 'near';
 const enter=n<55?1100:1800,exit=enter-300;
 return distance>=(previous==='far'?exit:enter)?'far':'near';
}
export function contextCellDistance(bounds,x,z){
 if(!bounds||![bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ,x,z].every(Number.isFinite))return 0;
 return Math.hypot(Math.max(bounds.minX-x,0,x-bounds.maxX),Math.max(bounds.minZ-z,0,z-bounds.maxZ));
}
