// A small opaque divided-glass finish for existing fictional Borderlands window panes.
// This is an art-directed diffuse reflection cue, not a live/environment reflection.
const SIZE=128;
const clamp=x=>Math.max(0,Math.min(1,x));const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
function hash(x,y){let v=Math.imul(x+971,374761393)^Math.imul(y+613,668265263);v=Math.imul(v^(v>>>13),1274126177);return((v^(v>>>16))>>>0)/4294967295;}
export function makeBorderlandsWindowPixels(){
 const data=new Uint8Array(SIZE*SIZE*4);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const u=(x+.5)/SIZE,v=(y+.5)/SIZE,sky=smooth((v-.12)/.77),edge=Math.min(u,1-u,v,1-v),pane=u<.5?-1:1,divider=Math.abs(u-.5);
  // Muted diffuse sky in upper glass, warmer deep interior at the sill. One soft
  // asymmetric streak hints at imperfect old panes without drawing a false landscape.
  const streak=Math.exp(-(((u-.29-(v-.5)*.11)*8)**2))*smooth((v-.37)/.55)*9;
  const cloud=(Math.sin(u*11+v*5)*Math.sin(v*9-u*3)*2.8+Math.sin(u*5-v*7)*2.2)*sky;
  const bevel=1-smooth(edge/.058),grain=(hash(x,y)-.5)*2.5,shadow=divider<.038?13*(1-smooth((divider-.019)/.019)):0;
  const base=[39+42*sky,48+47*sky,51+53*sky];
  const rgb=divider<.019? [184,174,154].map(c=>c+(u<.5?5:-9)):base.map((c,k)=>c+streak+cloud+pane*(k===0?2:3)+grain-bevel*13-shadow);
  const i=(y*SIZE+x)*4;for(let k=0;k<3;k++)data[i+k]=Math.round(Math.max(0,Math.min(255,rgb[k])));data[i+3]=255;
 }
 return {data,size:SIZE};
}
export function createBorderlandsWindowMaterial(T){
 const {data,size}=makeBorderlandsWindowPixels(),map=new T.DataTexture(data,size,size,T.RGBAFormat);
 map.name='Procedural Borderlands divided window glass';map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.ClampToEdgeWrapping;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
 return new T.MeshStandardMaterial({name:'Borderlands opaque divided glazing',map,color:0xffffff,roughness:.64,metalness:.025});
}
