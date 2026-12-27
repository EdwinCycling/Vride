const O=[954495.8,6459032.305];let pixels;
export const sourceFranceCoverScope=(real,sim,world,xmas)=>!!sim&&!world&&!xmas&&real?.simulation?.region==='france'&&Array.isArray(real.terrainOriginEPSG2154)&&real.terrainOriginEPSG2154.length===2&&real.terrainOriginEPSG2154.every((v,i)=>Number.isFinite(v)&&Math.abs(v-O[i])<.001);
export function decodeFranceCover(source){if(pixels)return pixels;const b=Uint8Array.from(atob(source.rle),c=>c.charCodeAt(0)),v=new DataView(b.buffer),out=new Uint8Array(source.grid*source.grid*4);let row=0;if(b.length%4)throw Error('Incomplete France source class runs');for(let i=0;i<b.length;i+=4){const count=v.getUint16(i,true),word=v.getUint16(i+2,true);if(!count||row+count>source.grid*source.grid)throw Error('Invalid France source cover run');const q=[word&15,(word>>4)&15,(word>>8)&15,(word>>12)&15].map(x=>x*17);for(let n=0;n<count;n++,row++)out.set(q,row*4);}if(row!==source.grid*source.grid)throw Error('Incomplete France cover grid');return pixels=out;}
export function makeFranceCoverTexture(THREE,source){const t=new THREE.DataTexture(decodeFranceCover(source),source.grid,source.grid,THREE.RGBAFormat,THREE.UnsignedByteType);t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;return t;}
export function franceCoverAt(source,x,z){const u=(x-source.sampleOriginLocal[0])/source.stepM,v=(z-source.sampleOriginLocal[1])/source.stepM;if(!Number.isFinite(u+v)||u<0||v<0||u>source.grid-1||v>source.grid-1)return [0,0,0,0];const a=Math.min(source.grid-2,Math.floor(u)),b=Math.min(source.grid-2,Math.floor(v)),fx=u-a,fy=v-b,data=decodeFranceCover(source);return [0,1,2,3].map(k=>((data[(b*source.grid+a)*4+k]*(1-fx)+data[(b*source.grid+a+1)*4+k]*fx)*(1-fy)+(data[((b+1)*source.grid+a)*4+k]*(1-fx)+data[((b+1)*source.grid+a+1)*4+k]*fx)*fy)/255);}
const SOURCE='snowAmt *= mix(1., smoothstep(0.0, 0.12, vMix.y), uBourgSnowGuard);',COLOR='#include <color_fragment>';
export function patchFranceSourceCover(shader,{texture,uniform}){if(!texture||!uniform||!Number.isFinite(uniform.value)||shader.fragmentShader.includes('uFranceSourceCover')||!shader.fragmentShader.includes(SOURCE)||!shader.fragmentShader.includes(COLOR))return false;shader.uniforms.uFranceSourceCover={value:texture};shader.uniforms.uFranceSourceCoverEnabled=uniform;shader.fragmentShader='uniform sampler2D uFranceSourceCover; uniform float uFranceSourceCoverEnabled;\n'+shader.fragmentShader.replace(SOURCE,`${SOURCE}
 vec2 frCovUV=(vTerrainWorld.xz+19815.)/39630.;
 vec4 frCov=texture2D(uFranceSourceCover,frCovUV);
 float frSum=dot(frCov,vec4(1.));
 float frWeight=clamp(frSum,0.,1.)*uFranceSourceCoverEnabled*step(0.,min(frCovUV.x,frCovUV.y))*step(max(frCovUV.x,frCovUV.y),1.)*(1.-snowAmt);
 vec4 frClass=frCov/max(frSum,.001);
 if(frWeight>.001){
  // Earth-observed surface classes, no geological lithology or new plants.
  float frBare=frClass.r,frGrass=frClass.g,frWood=frClass.b,frMoss=frClass.a;
  float frTarget=.94*frBare+.12*frGrass+.15*frWood+.47*frMoss;
  float frStrength=frBare*.94+frGrass*.72+frWood*.65+frMoss*.68;
  rockAmt=mix(rockAmt,max(frTarget,rockAmt*(.1+.36*frGrass+.31*frWood)),frWeight*frStrength);
  float frLum=dot(rc,vec3(.2126,.7152,.0722));
  vec3 frNeutral=mix(rc,vec3(frLum)*vec3(1.08,1.035,.97),.61);
  rc=mix(rc,frNeutral,frWeight*(frBare+.35*frMoss));
  float frGrassLum=dot(gc,vec3(.2126,.7152,.0722));
  vec3 frMeadow=mix(gc,vec3(frGrassLum)*vec3(.94,1.11,.76),.35);
  vec3 frForest=gc*vec3(.77,.85,.67)*(0.91+.1*l3);
  vec3 frLichen=mix(gc,vec3(frGrassLum)*vec3(1.04,1.05,.81),.57);
  gc=mix(gc,frBare*gc+frGrass*frMeadow+frWood*frForest+frMoss*frLichen,frWeight*.85);
 }`).replace(COLOR,`${COLOR}
 #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
 diffuseColor.rgb*=mix(vec3(1.),1./max(vColor.rgb,vec3(.35)),frWeight*(frClass.r*.78+frClass.a*.18));
 #endif`);return true;}
