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

// A third, context-only crown LOD is guarded by screen-space error, not by a
// fixed distance or graphics-detail percentage. 0.65 conservatively bounds
// the unit compensated octahedron/icosahedron solid silhouette deviation.
export const CONTEXT_ULTRA_CROWN_ERROR=.65;
export function contextWoodlandView(camera,width,height){
 camera?.updateWorldMatrix?.(true,false);
 const m=camera?.matrixWorld?.elements,p=camera?.projectionMatrix?.elements;
 if(!camera?.isPerspectiveCamera||!m||!p||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return null;
 const n=Math.hypot(m[8],m[9],m[10]),near=camera.near;
 const focal=Math.max(Math.abs(p[0])*width*.5,Math.abs(p[5])*height*.5);
 const radius=Math.hypot((1+Math.abs(p[8]))*width*.5,(1+Math.abs(p[9]))*height*.5)+1;
 if(![m[12],m[13],m[14],n,near,focal,radius].every(Number.isFinite)||n<=0||near<=0||focal<=0)return null;
 return {x:m[12],y:m[13],z:m[14],fx:-m[8]/n,fy:-m[9]/n,fz:-m[10]/n,near,pixels:Math.hypot(focal,radius)};
}
export function contextProjectedCrownError(b,maxScale,view){
 if(!b||!view||!Number.isFinite(maxScale)||maxScale<=0)return Infinity;
 // Nearest possible camera-space depth over the entire expanded crown box.
 // Projective Jacobian bound includes viewport edges and perspective division;
 // an off-axis or near-plane-crossing cell must retain its regular geometry.
 const depth=(view.fx>=0?b.minX-view.x:b.maxX-view.x)*view.fx+
  (view.fy>=0?b.minY-view.y:b.maxY-view.y)*view.fy+
  (view.fz>=0?b.minZ-view.z:b.maxZ-view.z)*view.fz;
 const deviation=CONTEXT_ULTRA_CROWN_ERROR*maxScale*view.pixels/depth;
 return depth>view.near&&Number.isFinite(deviation)&&deviation>=0?deviation:Infinity;
}
export function contextUltraCrownLod(pixelError,previous=false){
 // The exit threshold caps even a retained ultra cell below half a pixel.
 return Number.isFinite(pixelError)&&pixelError>=0&&pixelError<=(previous ? .40 : .30);
}
