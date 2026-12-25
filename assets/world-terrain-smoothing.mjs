// Monotone cubic interpolation rounds the facets of the coarse world grid.
// The original triangulated surface remains the reference at every road.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function tangent(a,b,c) {
 const left=b-a,right=c-b;
 if(left*right<=0)return 0;
 return Math.sign(left)*Math.min(Math.abs((c-a)*.5),3*Math.min(Math.abs(left),Math.abs(right)));
}
function cubic(a,b,c,d,t) {
 const m=tangent(a,b,c),n=tangent(b,c,d),t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*b+(t3-2*t2+t)*m+(-2*t3+3*t2)*c+(t3-t2)*n;
}
export function sampleSmoothTerrain(grid,x,z) {
 const {heights,width,height,originX,originZ,step}=grid;
 const fx=clamp((x-originX)/step,0,width-1),fz=clamp((z-originZ)/step,0,height-1);
 const ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz;
 const at=(a,b)=>heights[clamp(b,0,height-1)*width+clamp(a,0,width-1)];
 const row=b=>cubic(at(ix-1,b),at(ix,b),at(ix+1,b),at(ix+2,b),u);
 return cubic(row(iz-1),row(iz),row(iz+1),row(iz+2),v);
}
export function blendSmoothTerrain(linear,curved,roadDistance=Infinity) {
 return linear+(curved-linear)*smooth(12,40,roadDistance);
}
// Only the coarse terrain tiles use this material. The detail patch replaces
// their interior while the outer 16 m remain as an overlapping seam.
export function patchWorldTerrainCut(shader,uniform) {
 shader.uniforms.uWorldTerrainPatch=uniform;
 shader.fragmentShader='uniform vec3 uWorldTerrainPatch;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
  #include <clipping_planes_fragment>
  if(uWorldTerrainPatch.z>0. && max(abs(vTerrainWorld.x-uWorldTerrainPatch.x),abs(vTerrainWorld.z-uWorldTerrainPatch.y))<uWorldTerrainPatch.z)discard;
 `);
}
