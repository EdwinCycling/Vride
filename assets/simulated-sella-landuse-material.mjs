const sourceOrigin=[716527.4756763623,5155429.7860590685];
let pixels;
export const sourceSellaCoverScope=(real,sim,world,xmas)=>!!sim&&!world&&!xmas&&real?.simulation?.region==='sellaronda'&&Array.isArray(real.terrainOriginEPSG25832)&&real.terrainOriginEPSG25832.length===2&&real.terrainOriginEPSG25832.every((v,i)=>Number.isFinite(v)&&Math.abs(v-sourceOrigin[i])<.001);
export function decodeSellaCover(source){
 if(pixels)return pixels;
 const encoded=Uint8Array.from(atob(source.rle),c=>c.charCodeAt(0)),view=new DataView(encoded.buffer),out=new Uint8Array(source.grid*source.grid*4);let row=0;
 if(encoded.length%6)throw Error('Incomplete source cover runs');
 for(let i=0;i<encoded.length;i+=6){const count=view.getUint16(i,true);if(!count||row+count>source.grid*source.grid)throw Error('Invalid source cover run');for(let j=0;j<count;j++,row++)out.set(encoded.subarray(i+2,i+6),row*4);}
 if(row!==source.grid*source.grid)throw Error('Incomplete source cover grid');return pixels=out;
}
export function makeSellaCoverTexture(THREE,source){const t=new THREE.DataTexture(decodeSellaCover(source),source.grid,source.grid,THREE.RGBAFormat,THREE.UnsignedByteType);t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;return t;}
export function sellaCoverAt(source,x,z){const u=(x-source.sampleOriginLocal[0])/source.stepM,v=(z-source.sampleOriginLocal[1])/source.stepM;if(!Number.isFinite(u+v)||u<0||v<0||u>source.grid-1||v>source.grid-1)return [0,0,0,0];const a=Math.min(source.grid-2,Math.floor(u)),b=Math.min(source.grid-2,Math.floor(v)),fx=u-a,fy=v-b,data=decodeSellaCover(source);return [0,1,2,3].map(k=>((data[(b*source.grid+a)*4+k]*(1-fx)+data[(b*source.grid+a+1)*4+k]*fx)*(1-fy)+(data[((b+1)*source.grid+a)*4+k]*(1-fx)+data[((b+1)*source.grid+a+1)*4+k]*fx)*fy)/255);}
const SOURCE='snowAmt *= mix(1., smoothstep(0.0, 0.12, vMix.y), uBourgSnowGuard);';
const COLOR='#include <color_fragment>';
export function patchSellaSourceCover(shader,{texture,uniform}){
 if(!texture||!uniform||!Number.isFinite(uniform.value)||shader.fragmentShader.includes('uSellaSourceCover')||!shader.fragmentShader.includes(SOURCE)||!shader.fragmentShader.includes(COLOR))return false;
 shader.uniforms.uSellaSourceCover={value:texture};shader.uniforms.uSellaSourceCoverEnabled=uniform;
 shader.fragmentShader='uniform sampler2D uSellaSourceCover; uniform float uSellaSourceCoverEnabled;\n'+shader.fragmentShader.replace(SOURCE,`${SOURCE}
    vec2 sellaCoverUV=(vTerrainWorld.xz+6675.)/13350.;
    vec4 sellaCover=texture2D(uSellaSourceCover,sellaCoverUV);
    float sellaCoverWeight=uSellaSourceCoverEnabled*sellaCover.a*step(0.,min(sellaCoverUV.x,sellaCoverUV.y))*step(max(sellaCoverUV.x,sellaCoverUV.y),1.);
    vec3 sellaClass=sellaCover.rgb/max(dot(sellaCover.rgb,vec3(1.)),.001);
    float sellaBare=sellaClass.r+sellaClass.g;
    if(sellaCoverWeight>.001){
      // Only certified land-cover polygons influence the existing material.
      // Limestone/scree use the same local rock scan; no fake new mountains.
      float sellaTarget=.97*sellaClass.r+.76*sellaClass.g+.10*sellaClass.b;
      rockAmt=mix(rockAmt,sellaTarget,sellaCoverWeight*(sellaBare+.64*sellaClass.b));
      float sellaRockMix=sellaClass.g/max(sellaBare,.001);
      float sellaLum=dot(rc,vec3(.2126,.7152,.0722));
      vec3 sellaLime=mix(rc,vec3(sellaLum)*vec3(1.09,1.065,1.01),.81);
      vec3 sellaScree=mix(rc,vec3(sellaLum)*vec3(1.06,1.00,.92),.74);
      rc=mix(rc,mix(sellaLime,sellaScree,sellaRockMix),sellaCoverWeight*sellaBare);
    }`).replace(COLOR,`${COLOR}
    #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
      // At mapped bare cover, neutralize only the authored green vertex tint.
      // Keep snow and original near-road / unknown coverage shading unchanged.
      diffuseColor.rgb*=mix(vec3(1.),1./max(vColor.rgb,vec3(.35)),sellaCoverWeight*sellaBare*(1.-snowAmt)*.85);
    #endif`);return true;
}
