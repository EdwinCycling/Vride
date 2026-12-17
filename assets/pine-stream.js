// A small stream under each wooden bridge, not an elevated, horizontal lake.
// This is decorative only: the terrain, deck and riding surface remain unchanged.
export function buildPineStream(bridge,groundAt,roadY){
  const {x,z,tx,tz}=bridge, nx=-tz,nz=tx;
  const span=bridge.streamWidthMeters, steps=Math.ceil(span/.48), cap=roadY-(bridge.waterDropMeters??.7);
  const position=[],index=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,u=2*t-1,cross=u*span/2;
    const taper=Math.max(0,Math.sin(Math.PI*t));
    const center=.18*Math.sin(u*4.3)+.17*Math.sin(u*2.7);
    const half=.045+(.82+.16*Math.cos(4*u)+.09*Math.sin(9*u))*Math.pow(taper,.7);
    for(const side of [-1,1]){
      const along=center+side*half,X=x+cross*nx+along*tx,Z=z+cross*nz+along*tz;
      // Extend into the bank (where terrain naturally hides the ribbon), never across air.
      position.push(X,Math.min(cap,groundAt(X,Z)+.047*taper),Z);
    }
    if(i>0){const k=i*2;index.push(k-2,k,k-1,k-1,k,k+1);}
  }
  return {position:Float32Array.from(position),index:Uint16Array.from(index)};
}
