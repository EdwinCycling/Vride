/** Weathered canyon rock only on the existing procedural slope geometry.
 * Uses the actual route footprint, not a global world/color heuristic. The
 * road, support geometry, water, shadows and trainer profile are unchanged. */
const STEP=740,END_GAP=440;
export function windCanyonRockSegments(samples){
 const road=samples.filter(p=>p.segmentId==='windy-canyon');if(road.length<2)return [];
 const end=road.at(-1).segmentProgressMeters,at=m=>road.reduce((a,b)=>Math.abs(a.segmentProgressMeters-m)<Math.abs(b.segmentProgressMeters-m)?a:b,road[0]),out=[];
 for(let m=END_GAP;m<end-END_GAP;m+=STEP){const a=at(m),b=at(Math.min(end-END_GAP,m+STEP));out.push([a.x,a.z,b.x,b.z]);}
 return out;
}
export function patchWindCanyonRockShading(shader,THREE,samples,enabled={value:1}){
 const segments=windCanyonRockSegments(samples);if(!segments.length)return false;
 const color=shader.fragmentShader,declAnchor='float rockAmt = smoothstep(0.3, 0.7, vMix.x + (l2 - 0.3) * 0.9);',shadeAnchor='#include <roughnessmap_fragment>';
 if(!color.includes(declAnchor)||!color.includes(shadeAnchor))return false;
 shader.uniforms.uVrideCanyonRockEdges={value:segments.map(a=>new THREE.Vector4(...a))};
 shader.uniforms.uVrideCanyonRockEnabled=enabled;
 const xs=segments.flatMap(v=>[v[0],v[2]]),zs=segments.flatMap(v=>[v[1],v[3]]);
 const bound=[Math.min(...xs)-520,Math.min(...zs)-520,Math.max(...xs)+520,Math.max(...zs)+520].map(x=>x.toFixed(2));
 const decl=`uniform float uVrideCanyonRockEnabled;
uniform vec4 uVrideCanyonRockEdges[${segments.length}];
float vrideCanyonRockDistance(vec2 p){
 if(p.x<${bound[0]}||p.y<${bound[1]}||p.x>${bound[2]}||p.y>${bound[3]})return 1.e6;
 float d2=1.e12;
 for(int i=0;i<${segments.length};i++){
  vec4 a=uVrideCanyonRockEdges[i];vec2 v=a.zw-a.xy;vec2 q=p-a.xy;
  vec2 e=q-v*clamp(dot(q,v)/max(dot(v,v),.001),0.,1.);d2=min(d2,dot(e,e));
 }
 return sqrt(d2);
}
`;
 // The rock amount uses derivatives of the real mesh; low flat road terraces
 // keep grass and dry scrub, steep banks acquire irregular mineral exposure.
 shader.fragmentShader=decl+color.replace(declAnchor,`${declAnchor}
 float canyonD=1.e6;float canyonRockMask=0.;vec3 canyonRockColor=vec3(0.);
 vec3 canyonGroundNormal=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));
 if(uVrideCanyonRockEnabled>.5&&vTerrainDist<1450.0){
  canyonD=vrideCanyonRockDistance(vTerrainWorld.xz);
  if(canyonD<520.){
   vec3 gn=canyonGroundNormal;
   float slope=sqrt(max(0.,1.-gn.y*gn.y))/max(.05,abs(gn.y));
   float geologicalNoise=.52+.23*sin(vTerrainWorld.x*.041+vTerrainWorld.z*.013)+.17*cos(vTerrainWorld.z*.063-vTerrainWorld.y*.09);
   float bedding=.5+.5*sin(vTerrainWorld.y*.23+(vTerrainWorld.x+vTerrainWorld.z)*.006+sin(vTerrainWorld.z*.016)*1.3);
   float rockSlope=smoothstep(.15,.43,slope+geologicalNoise*.08);
   float roadside=smoothstep(22.,60.,canyonD)*(1.-smoothstep(325.,520.,canyonD));
   canyonRockMask=roadside*rockSlope*(.48+.38*geologicalNoise+.14*bedding)*(1.-smoothstep(1040.,1450.,vTerrainDist));
   canyonRockColor=mix(r1,r2,.44)*vec3(.92,.78,.62)*(.72+.27*bedding+.21*l3);
  }
 }`).replace(shadeAnchor,`if(canyonRockMask>.001)diffuseColor.rgb=mix(diffuseColor.rgb,canyonRockColor*mix(1.,vShade,uSunAmt),canyonRockMask);
 ${shadeAnchor}`);
 return true;
}
