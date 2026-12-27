// Visual-only meadow breakup for uncultivated, synthetic native Valley terrain.
// Keep the coordinates fixed in world space so the grass stays steady as the
// rider moves and texture detail crosses differently tiled terrain meshes.
const SOURCE='float meadowTexture=dot(r1,vec3(.30,.58,.12))*.20+l2*.50+l3*.30;';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const naturalMeadowWeight=(x,z,[cx,cz])=>1-smooth(1120,1600,Math.max(Math.abs(x-cx),Math.abs(z-cz)));
// Mirrors the GLSL mapping for deterministic source/periodicity checks. Two
// differently oriented noncommensurate scales, with a continuous phase warp.
export function naturalMeadowCoords(x,z,[cx,cz]){
  x-=cx; z-=cz;
  const ax=.8*x-.6*z,az=.6*x+.8*z,bx=.358*x+.934*z,bz=-.934*x+.358*z;
  return [[(ax+23*Math.sin(az*.014+.7))/173,(az+19*Math.sin(ax*.011-.53))/173],
    [(bx+8*Math.sin(bz*.037+1.4))/47.3,(bz+7*Math.sin(bx*.029-.32))/47.3]];
}
export function patchNaturalMeadowShader(shader,{center,enabled}){
  if(!enabled)return;
  if(!shader.fragmentShader.includes(SOURCE))throw Error('Natural meadow source hook changed');
  shader.uniforms.uVrideNaturalMeadowCenter={value:center};
  shader.fragmentShader=`uniform vec2 uVrideNaturalMeadowCenter;
    float vrideNaturalMeadowWeight(vec2 p){
      return 1.-smoothstep(1120.,1600.,max(abs(p.x),abs(p.y)));
    }
  `+shader.fragmentShader.replace(SOURCE,`${SOURCE}
    vec2 organicP=vTerrainWorld.xz-uVrideNaturalMeadowCenter;
    float naturalMeadowBlend=vrideNaturalMeadowWeight(organicP)*smoothstep(22.,105.,vTerrainDist)
      *(1.-smoothstep(.38,.72,vMix.x))*(1.-desert);
    if(naturalMeadowBlend > 0.001){
      vec2 a=mat2(.8,.6,-.6,.8)*organicP;
      vec2 b=mat2(.358,-.934,.934,.358)*organicP;
      vec2 ua=(a+vec2(23.*sin(a.y*.014+.7),19.*sin(a.x*.011-.53)))/173.;
      vec2 ub=(b+vec2(8.*sin(b.y*.037+1.4),7.*sin(b.x*.029-.32)))/47.3;
      float naturalMeadowTexture=dot(texture2D(uRock,ua).rgb,vec3(.30,.58,.12))*.68
        +dot(texture2D(uRock,ub).rgb,vec3(.30,.58,.12))*.32;
      meadowTexture=mix(meadowTexture,naturalMeadowTexture,naturalMeadowBlend);
      // Remove the highly repeated close-up grass photograph from distant hills;
      // retain the same colour response and fully preserve the near-road texture.
      vec3 organicGrass=texture2D(map,ub*2.7).rgb;
      organicGrass=mix(organicGrass,vec3(organicGrass.g*.63,organicGrass.g*1.20,organicGrass.g*.47),.40);
      organicGrass*=.91+.18*naturalMeadowTexture;
      gc=mix(gc,organicGrass,naturalMeadowBlend*.82);
    }`);
}
