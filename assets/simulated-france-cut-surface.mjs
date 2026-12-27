// Representative material on artificial France SIM cut/fill slopes only. The
// existing source terrain interpolation supplies background grass/rock/snow
// tendency. No botanical survey or rock-stratum map is asserted.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function frenchCutSurfaceWeights({y,groundY,ny,rock,snow}){
 if(![y,groundY,ny,rock,snow].every(Number.isFinite))return [0,0];
 const slope=Math.abs(ny),safeRim=smooth(.08,.70,Math.abs(y-groundY));
 // Actual naturally near-vertical faces, exact source rim and source snow
 // remain undisturbed. Only less severe artificial cut faces are dressed.
 const blend=safeRim*smooth(.24,.62,slope)*(1-smooth(.25,.85,snow));
 const turf=smooth(.42,.82,slope)*(1-smooth(.18,.75,rock))*(1-smooth(1750,2320,y))*(1-smooth(.04,.40,snow));
 return [blend,turf];
}
const SOURCE='diffuseColor.rgb *= mix(mix(gc, rc, rockAmt),';
export function createFrenchCutSurface(){
 const enabled={value:1},stats={vertices:0,active:0,turf:0,protected:0};
 return {enabled,stats,sample(args,out,offset){const [w,t]=frenchCutSurfaceWeights(args);out[offset]=w;out[offset+1]=t;stats.vertices++;if(w>.001){stats.active++;if(t>.20)stats.turf++;}else stats.protected++;},patch(shader){
  if(shader.fragmentShader.includes('uVrideFrenchCutSurface')||!shader.fragmentShader.includes(SOURCE)||!shader.vertexShader.includes('#include <begin_vertex>'))return false;
  shader.uniforms.uVrideFrenchCutSurface=enabled;
  shader.vertexShader='attribute vec2 aFrenchCutSurface; varying vec2 vFrenchCutSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFrenchCutSurface=aFrenchCutSurface;');
  shader.fragmentShader='uniform float uVrideFrenchCutSurface; varying vec2 vFrenchCutSurface;\n'+shader.fragmentShader.replace(SOURCE,`
    float frenchCutWeight=uVrideFrenchCutSurface*vFrenchCutSurface.x;
    if(frenchCutWeight>.001){
      // Same existing scanned rock UV source; surface-aligned triplanar
      // sampling keeps steep faces mineral rather than stretched top-down dirt.
      vec3 nCut=abs(normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld))));
      vec3 axesCut=nCut*nCut*nCut; axesCut/=max(.001,dot(axesCut,vec3(1.)));
      vec3 pCut=vTerrainWorld;
      vec3 stoneCut=texture2D(uRock,pCut.zy*.52).rgb*axesCut.x
        +texture2D(uRock,pCut.xz*.52).rgb*axesCut.y
        +texture2D(uRock,pCut.xy*.52).rgb*axesCut.z;
      vec2 patchCut=mat2(.8,.6,-.6,.8)*pCut.xz;
      vec3 turfCut=mix(texture2D(map,(patchCut+vec2(1.9*sin(patchCut.y*.22),1.6*sin(patchCut.x*.19)))*.32).rgb, gc,.30);
      float strataCut=dot(texture2D(uRock,(patchCut+vec2(2.2*sin(pCut.y*.47),pCut.y*.61))*.069).rgb,vec3(.30,.58,.12));
      float stoneLuma=dot(stoneCut,vec3(.30,.58,.12));
      vec3 mineralCut=mix(stoneCut,vec3(.09)+stoneLuma*vec3(.94,.99,1.03),.73)*(.91+.25*strataCut);
      float turfCover=vFrenchCutSurface.y*smoothstep(.15,.55,strataCut)*.88;
      rc=mix(rc,mineralCut,frenchCutWeight*.94);
      gc=mix(gc,turfCut,frenchCutWeight*.76);
      rockAmt=mix(rockAmt,max(.12,rockAmt*(1.-turfCover)),frenchCutWeight);
    }
    ${SOURCE}`);
  return true;
 }};
}
