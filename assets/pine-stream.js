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
// A single physical owner for the deck. Plank seams are in the material only:
// individual separated boxes left wheel-sized holes in the rendered road.
export function createPineBridgeDeck(THREE,bridge,deckY,{side,top}){
  const width=bridge.deckWidthMeters??2.55,length=bridge.deckLengthMeters,height=.12;
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,length),[side,side,top,side,side,side]);
  mesh.name='Pine Hollow bridge deck';mesh.rotation.y=Math.atan2(bridge.tx,bridge.tz);
  mesh.position.set(bridge.x,deckY-height*.5,bridge.z);mesh.castShadow=true;mesh.receiveShadow=true;
  return mesh;
}
// Deterministic horizontal boards (one texture, one deck); the weathered grain
// and narrow shadow lines are not holes or displaced contact geometry.
export function pineBridgeDeckTexture(THREE,length,canvas){
  canvas.width=512;canvas.height=1024;const ctx=canvas.getContext('2d');
  const n=Math.ceil(length/.38),h=canvas.height/n;
  const shades=['#846447','#755536','#8a6c4c','#72583d','#967650'];
  for(let i=0;i<n;i++){
    const y=i*h;ctx.fillStyle=shades[(i*7+3)%shades.length];ctx.fillRect(0,y,canvas.width,h+1);
    for(let k=0;k<57;k++){
      const a=(Math.sin((i+1)*149.7+(k+1)*83.2)*43758.5453)%1, f=Math.abs(a);
      ctx.strokeStyle=k%3===0?'rgba(234,213,181,.085)':'rgba(48,31,20,.14)';ctx.lineWidth=.5+(k%4)*.26;
      const start=y+2+f*Math.max(1,h-4);ctx.beginPath();ctx.moveTo(0,start);
      for(let x=32;x<=512;x+=32)ctx.lineTo(x,start+Math.sin(x*.019+i+k*.17)*(.35+f*.85));ctx.stroke();
    }
    if(i>0){ctx.fillStyle='rgba(36,24,17,.67)';ctx.fillRect(0,y,512,1.8);ctx.fillStyle='rgba(209,171,125,.22)';ctx.fillRect(0,y+1.8,512,1);}
    for(const x of [18,494]){ctx.fillStyle='rgba(44,40,36,.64)';ctx.beginPath();ctx.arc(x,y+h*.5,1.8,0,Math.PI*2);ctx.fill();}
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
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
