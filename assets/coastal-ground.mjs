// A route-local visual dune belt derived from the existing fictional shoreline.
// The mask affects only terrain material, never the road, water or elevation field.
import {coastalDuneRise} from './world-coast.js?v=6';
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,z){
 let n=Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca77);n=Math.imul(n^(n>>>16),0x21f0aaad);return((n^(n>>>15))>>>0)/4294967296;
}
function noise(x,z,frequency){
 const fx=x*frequency,fz=z*frequency,ix=Math.floor(fx),iz=Math.floor(fz),tx=smooth(0,1,fx-ix),tz=smooth(0,1,fz-iz),a=hash(ix,iz),b=hash(ix+1,iz),c=hash(ix,iz+1),d=hash(ix+1,iz+1);
 return (a+(b-a)*tx)*(1-tz)+(c+(d-c)*tx)*tz;
}
export function coastalGroundMask(x,z,{shore,ground,nearest,water=()=>false,relief=()=>0}){
 const inland=shore(x)-z,h=ground(x,z);
 if(!Number.isFinite(inland+h)||inland<29||inland>195||h<.7||h>36||water(x,z))return 0;
 const r=nearest(x,z,180);if(r&&r.kind!=='coast')return 0;
 // Texture cells are six metres: retain a conservative zero-mask apron so
 // bilinear interpolation cannot tint the road or the first shoulder metres.
 const dist=r?.d??180;if(dist<20)return 0;
 const ys=[ground(x-3,z),ground(x+3,z),ground(x,z-3),ground(x,z+3)];if(!ys.every(Number.isFinite))return 0;
 const slope=Math.hypot((ys[1]-ys[0])/6,(ys[3]-ys[2])/6);if(slope>.65)return 0;
 const crest=Math.max(sat(coastalDuneRise(x,inland,dist)/6),sat(relief(x,z)/3.2));
 const irregular=.67*noise(x,z,.036)+.33*noise(x+83,z-135,.087);
 const belt=smooth(29,48,inland)*(1-smooth(112,195,inland))*smooth(20,38,dist)*(1-smooth(.36,.65,slope));
 // Exposed sand follows broken foredune crests, with connected meadow pockets.
 return belt*Math.max(.12+.87*smooth(.28,.64,irregular),crest*.82)*(.55+.45*crest);
}
export function buildCoastalGroundTexture(args){
 const {samples,shore}=args;
 const rows=samples.filter(p=>p.segmentId==='coast-west'&&shore(p.x)-p.z>=55&&shore(p.x)-p.z<225);
 if(rows.length<2)return null;
 const step=6,minX=Math.floor((Math.min(...rows.map(p=>p.x))-120)/step)*step,maxX=Math.ceil((Math.max(...rows.map(p=>p.x))+120)/step)*step;
 const nearZ=rows.map(p=>shore(p.x)),minZ=Math.floor((Math.min(...nearZ)-200)/step)*step,maxZ=Math.ceil((Math.max(...nearZ)+12)/step)*step;
 const width=Math.ceil((maxX-minX)/step)+1,height=Math.ceil((maxZ-minZ)/step)+1;
 if(width>512||height>512||width<2||height<2)return null;
 const data=new Uint8Array(width*height);
 for(let iz=0;iz<height;iz++)for(let ix=0;ix<width;ix++){
  // Fade at the bounded tile edge rather than leaving a visible rectangular seam.
  const taper=smooth(0,6,Math.min(ix,iz,width-1-ix,height-1-iz));
  data[iz*width+ix]=Math.round(255*coastalGroundMask(minX+ix*step,minZ+iz*step,args)*taper);
 }
 return {data,width,height,minX,minZ,step};
}
const coastalGroundTextures=new WeakMap();
export function patchCoastalGroundShading(shader,THREE,mask,enabled={value:1}){
 if(!mask||!shader.fragmentShader.includes('#include <roughnessmap_fragment>')||!shader.fragmentShader.includes('#include <normal_fragment_maps>'))return false;
 let texture=coastalGroundTextures.get(mask);if(!texture){texture=new THREE.DataTexture(mask.data,mask.width,mask.height,THREE.RedFormat,THREE.UnsignedByteType);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;coastalGroundTextures.set(mask,texture);}
 shader.uniforms.uVrideCoastalGround={value:texture};shader.uniforms.uVrideCoastalGroundEnabled=enabled;shader.uniforms.uVrideCoastalGroundBounds={value:new THREE.Vector4(mask.minX,mask.minZ,mask.step*mask.width,mask.step*mask.height)};
 shader.fragmentShader='uniform sampler2D uVrideCoastalGround;\nuniform vec4 uVrideCoastalGroundBounds;\nuniform float uVrideCoastalGroundEnabled;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
 float coastalGroundMask=0.;
 if(uVrideCoastalGroundEnabled>.5&&vTerrainDist<1100.){
   vec2 uv=(vTerrainWorld.xz-uVrideCoastalGroundBounds.xy+vec2(3.))/uVrideCoastalGroundBounds.zw;
   if(all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.))))coastalGroundMask=texture2D(uVrideCoastalGround,uv).r*(1.-smoothstep(560.,1100.,vTerrainDist));
 }
 if(coastalGroundMask>.001){
   float grain=dot(texture2D(uSand,vTerrainWorld.xz*.083).rgb,vec3(.30,.58,.12));
   float broad=.5+.5*sin(vTerrainWorld.x*.041+sin(vTerrainWorld.z*.038));
   vec3 vrideDuneSand=mix(vec3(.43,.36,.25),vec3(.72,.63,.46),clamp(grain*.8+broad*.22,0.,1.));
   diffuseColor.rgb=mix(diffuseColor.rgb,vrideDuneSand*mix(1.,vShade,uSunAmt),coastalGroundMask*.97);
 }
 #include <roughnessmap_fragment>`).replace('#include <normal_fragment_maps>',`
 vec3 coastalMacroNormal=normal;
 #include <normal_fragment_maps>
 if(coastalGroundMask>.001)normal=normalize(mix(normal,coastalMacroNormal,coastalGroundMask*.86));`);
 return true;
}
