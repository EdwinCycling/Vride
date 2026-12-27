// Representative mineral treatment of the existing Sella SIM engineered cut
// slopes. The visible slope weights use existing terrain source tendencies;
// no measured lithology, absolute terrain or road shape is asserted.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function sellaCutSurfaceWeights({y,groundY,ny,rock,snow}){
 if(![y,groundY,ny,rock,snow].every(Number.isFinite))return [0,0];
 const slope=Math.abs(ny),safeRim=smooth(.08,.80,Math.abs(y-groundY)),snowGuard=1-smooth(.06,.48,snow),sourceCliff=smooth(.58,.90,rock)*(1-smooth(.12,.34,slope)),mineral=1-smooth(.42,.82,slope);
 // Existing source cliff and snow retain original material. A steep artificial
 // cut through grass can reveal a muted mineral face rather than a black-green
 // stripe; mild shoulder slopes and exact rim retain the background material.
 const blend=safeRim*snowGuard*(1-sourceCliff)*(.28+.72*mineral),stone=Math.max(smooth(.30,.75,rock)*.62,mineral*.92);
 return [blend,stone];
}
const SOURCE='diffuseColor.rgb *= mix(mix(gc, rc, rockAmt),',COLOR='#include <color_fragment>';
export function createSellaCutSurface(){
 const enabled={value:1},stats={vertices:0,active:0,mineral:0,protected:0};
 return {enabled,stats,cacheKey:'sella-mineral-surface-v1',sample(args,out,offset){const [w,t]=sellaCutSurfaceWeights(args);out[offset]=w;out[offset+1]=t;stats.vertices++;if(w>.001){stats.active++;if(t>.20)stats.mineral++;}else stats.protected++;},patch(shader){
  if(shader.fragmentShader.includes('uVrideSellaCutSurface')||!shader.fragmentShader.includes(SOURCE)||!shader.fragmentShader.includes(COLOR)||!shader.vertexShader.includes('#include <begin_vertex>'))return false;
  shader.uniforms.uVrideSellaCutSurface=enabled;
  // Attribute name retained for compatible shared cut renderer; only this
  // Sella scoped material uses the new independent shader/uniform.
  shader.vertexShader='attribute vec2 aFrenchCutSurface; varying vec2 vSellaCutSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSellaCutSurface=aFrenchCutSurface;');
  shader.fragmentShader='uniform float uVrideSellaCutSurface; varying vec2 vSellaCutSurface;\n'+shader.fragmentShader.replace(SOURCE,`
    float sellaCutMineral=uVrideSellaCutSurface*vSellaCutSurface.x*vSellaCutSurface.y;
    if(sellaCutMineral>.001){
      // Same existing local scanned rock; actual cut-aligned triplanar texture
      // avoids stretching a ground photo vertically up the exposed slope.
      vec3 nCutS=abs(normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld))));
      vec3 axesCutS=nCutS*nCutS*nCutS;axesCutS/=max(.001,dot(axesCutS,vec3(1.)));
      vec3 pCutS=vTerrainWorld;
      vec3 scanS=texture2D(uRock,pCutS.zy*.46).rgb*axesCutS.x
        +texture2D(uRock,pCutS.xz*.46).rgb*axesCutS.y
        +texture2D(uRock,pCutS.xy*.46).rgb*axesCutS.z;
      vec2 macroS=mat2(.8,.6,-.6,.8)*pCutS.xz;
      float strataS=dot(texture2D(uRock,(macroS+vec2(2.1*sin(pCutS.y*.41),1.9*sin(macroS.x*.027)))*.057).rgb,vec3(.30,.58,.12));
      float lumS=dot(scanS,vec3(.2126,.7152,.0722));
      vec3 limeS=mix(scanS,vec3(.065)+lumS*vec3(1.07,1.035,.975),.80)*(.90+.24*strataS);
      rc=mix(rc,limeS,sellaCutMineral*.92);
      rockAmt=mix(rockAmt,max(rockAmt,.76),sellaCutMineral*.70);
    }
    ${SOURCE}`).replace(COLOR,`${COLOR}
    #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
      // Only actual engineered mineral faces lose part of inherited green
      // meadow vertex tint. No bright grass band, snow or exact crest change.
      diffuseColor.rgb*=mix(vec3(1.),1./max(vColor.rgb,vec3(.45)),sellaCutMineral*(1.-snowAmt)*.58);
    #endif`);return true;
 }};
}
