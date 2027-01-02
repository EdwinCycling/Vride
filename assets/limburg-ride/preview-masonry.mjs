import {farmsteadModel} from '../../assets/landscape-homestead.js';

// Reuse the shared farmstead's brick atlas for the mapped Limburg façades.
export function createPreviewMasonry(T){
  const canvas2d=(w,h)=>{
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    return [canvas,canvas.getContext('2d')];
  };
  const [geometry,material]=farmsteadModel(T,canvas2d);
  const [canvas,ctx]=canvas2d(256,256);
  ctx.drawImage(material.map.image,0,256,256,256,0,0,256,256);
  // Keep the atlas relief while allowing each building to retain its tint.
  const pixels=ctx.getImageData(0,0,256,256),p=pixels.data;
  for(let i=0;i<p.length;i+=4){
    const shade=Math.round(167+.30*p[i]+.10*p[i+1]);
    p[i]=p[i+1]=p[i+2]=Math.min(255,shade);
  }
  ctx.putImageData(pixels,0,0);
  geometry.dispose();material.map.dispose();material.dispose();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}
