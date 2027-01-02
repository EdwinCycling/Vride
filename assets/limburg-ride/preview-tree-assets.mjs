// A small, tileable bark texture for the instanced middle-distance trees.
export function createPreviewBark(T){
  const width=128,height=256,data=new Uint8Array(width*height*4),tau=Math.PI*2;
  const hash=(x,y)=>{let n=Math.imul(x+31,374761393)^Math.imul(y+17,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=x/width*tau,v=y/height*tau;
    const ridge=Math.sin(21*u+1.4*Math.sin(3*v+2*u)+.7*Math.sin(7*v-u));
    const crack=Math.pow(Math.max(0,-ridge),6),grain=hash(x,y)-.5;
    const tone=1+.09*Math.sin(7*u+Math.sin(2*v))-.30*crack+.09*grain,k=(y*width+x)*4;
    data[k]=Math.round(104*tone);data[k+1]=Math.round(88*tone);data[k+2]=Math.round(69*tone);data[k+3]=255;
  }
  const map=new T.DataTexture(data,width,height,T.RGBAFormat);
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function treeBranches(item,variation){
  const result=[],s=item.scale;
  for(let i=0;i<2;i++){
    const a=item.yaw+i*2.7+variation*.6,dx=Math.cos(a),dz=Math.sin(a);
    result.push({a:[item.x+dx*.08*s,item.y+(4.0+i*.55)*s,item.z+dz*.08*s],
      b:[item.x+dx*(1.15+variation*.65)*s,item.y+(6.6+i*.38)*s,item.z+dz*(1.15+variation*.65)*s],
      radius:(.19-i*.035)*s});
  }
  return result;
}
