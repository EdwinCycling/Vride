// Scoped winter mineral retention on genuine uphill engineered Alpine cut walls only.
// Existing surveyed terrain/road, native wall geometry, weather and physics are untouched.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function alpineCutSnowWeights({y,groundY,ny,rock,snow}){
 if(![y,groundY,ny,rock,snow].every(Number.isFinite))return [0,0];
 const altitude=smooth(1400,1900,y),rim=smooth(.08,.55,groundY-y),steep=1-smooth(.70,.88,Math.abs(ny));
 return [altitude*rim*steep,Math.max(smooth(.25,.8,rock),steep*.80)];
}
const LEVEL='float level=uWinterDepth+noiseField;',LOAD='float loadAt=.155;',WIDTH='float powderWidth=.105;',SLUSH='diffuseColor.rgb=mix(diffuseColor.rgb,ice,slush*.54);';
export function createAlpineCutSnow(){
 const enabled={value:1},stats={vertices:0,active:0};return {enabled,stats,cacheKey:'alpine-cut-snow-v1',sample(args,out,offset){const q=alpineCutSnowWeights(args);out.set(q,offset);stats.vertices++;if(q[0]>.001)stats.active++;},patch(shader){
  if(shader.fragmentShader.includes('uAlpineCutSnow')||!shader.fragmentShader.includes('uniform float uWinterDepth;')||!shader.fragmentShader.includes('varying vec3 vTerrainWorld')||!shader.fragmentShader.includes('uRock')||![LEVEL,LOAD,WIDTH,SLUSH].every(k=>shader.fragmentShader.includes(k))||!shader.vertexShader.includes('#include <begin_vertex>'))return false;
  shader.uniforms.uAlpineCutSnow=enabled;
  shader.vertexShader='attribute vec2 aAlpineCutSnow; varying vec2 vAlpineCutSnow;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vAlpineCutSnow=aAlpineCutSnow;');
  shader.fragmentShader='uniform float uAlpineCutSnow; varying vec2 vAlpineCutSnow;\n'+shader.fragmentShader.replace(LEVEL,`
   // Only the measured wall mask, not the shoulder, roof, original source rim or fill.
   float cutWinterWeight=clamp(uAlpineCutSnow,0.,1.)*vAlpineCutSnow.x*(1.-smoothstep(100.,180.,vTerrainDist));
   float cutStone=vAlpineCutSnow.y;
   float cutWinterLoad=cutWinterWeight*(.36+.20*cutStone);
   if(cutWinterWeight>.001){
     // Same existing scanned rock, projected on the actual wall plane. No fake strata.
     vec3 cutAxis=abs(normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld))));
     cutAxis=cutAxis*cutAxis*cutAxis;cutAxis/=max(dot(cutAxis,vec3(1.)),.001);
     vec3 cutP=vTerrainWorld;
     vec3 cutScan=texture2D(uRock,cutP.zy*.46).rgb*cutAxis.x+texture2D(uRock,cutP.xz*.46).rgb*cutAxis.y+texture2D(uRock,cutP.xy*.46).rgb*cutAxis.z;
     float cutLum=dot(cutScan,vec3(.2126,.7152,.0722));
     vec3 cutMineral=mix(cutScan,vec3(.065)+cutLum*vec3(1.05,1.02,.97),.72);
     diffuseColor.rgb=mix(diffuseColor.rgb,cutMineral*mix(1.,vShade,uSunAmt),cutWinterWeight*cutStone*.72);
     // Calm persistent snow on actual rock surface; use existing world drifts, not speckle.
     float cutField=(drift-.5)*.24+(lumps-.5)*.06+grit*.02;
     noiseField=mix(noiseField,cutField,cutWinterWeight);
     grit*=1.-.75*cutWinterWeight;grain*=1.-.92*cutWinterWeight;
   }
   ${LEVEL}`).replace(LOAD,`${LOAD} loadAt+=cutWinterLoad;`).replace(WIDTH,'float powderWidth=.105+.035*cutWinterWeight;').replace(SLUSH,'diffuseColor.rgb=mix(diffuseColor.rgb,ice,slush*.54*(1.-.55*cutWinterWeight*cutStone));');return true;
 }};
}
