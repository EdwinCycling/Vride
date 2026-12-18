// A small stream under each wooden bridge, not an elevated, horizontal lake.
// This is decorative only: the terrain, deck and riding surface remain unchanged.
export function pineBend(u){
  const f=Math.min(1,Math.abs(u)*3.3);
  return .18*Math.sin(u*4.3)+.17*Math.sin(u*2.7)+f*(.59*Math.sin(7.8*u+.6)+.21*Math.sin(13*u-1.4));
}
export function buildPineStream(bridge,groundAt,roadY){
  const {x,z,tx,tz}=bridge, nx=-tz,nz=tx;
  const span=bridge.streamWidthMeters, steps=Math.ceil(span/.48), cap=roadY-(bridge.waterDropMeters??.7);
  const position=[],index=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,u=2*t-1,cross=u*span/2;
    const taper=Math.max(0,Math.sin(Math.PI*t));
    const center=pineBend(u);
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
// Dry-stone end walls only. Coordinates are relative to the existing deck;
// keep the center of the stream, terrain and riding surface untouched.
export function pineBridgeAbutments(bridge,groundAt,deckY){
  const half=bridge.deckLengthMeters/2, width=bridge.deckWidthMeters??2.55;
  const {x,z,tx,tz}=bridge, depth=Math.min(.76,half*.38);
  const blocks=[];
  for(const side of [-1,1]){
    const along=side*(half-depth/2);
    const sampled=[-.43,0,.43].map(k=>groundAt(x+tx*along-tz*k*width,z+tz*along+tx*k*width));
    if(!sampled.every(Number.isFinite))continue;
    const top=deckY-.027,bottom=Math.min(top-.32,Math.min(...sampled)-.12);
    if(top-bottom>4.0)return [];
    const rows=Math.min(8,Math.max(2,Math.ceil((top-bottom)/.31)));
    const step=(top-bottom)/rows;
    for(let j=0;j<rows;j++){
      const n=j===rows-1?3:(j%2?5:4);
      const total=width*(.98-.11*j/(rows-1));
      const weights=Array.from({length:n},(_,i)=>1+.19*Math.sin(1.7*i+2.6*j+side));
      const sum=weights.reduce((a,b)=>a+b,0);
      let edge=-total/2;
      for(let i=0;i<n;i++){
        const w=total*weights[i]/sum;
        blocks.push({along,across:edge+w/2,
          y:bottom+(j+.50)*step,height:step-.015,width:w-.012,
          depth:depth*(.90+.10*Math.cos(1.7*i+j)),shade:(i+2*j+(side>0?1:0))%5});
        edge+=w;
      }
    }
  }
  return blocks;
}
