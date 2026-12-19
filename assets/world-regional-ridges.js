const tuning={
 'greenfell-climb':{step:540,offset:370,long:660,wide:365,rise:61},
 'greenfell-descent':{step:550,offset:380,long:655,wide:350,rise:56},
 'pine-hollow-mtb':{step:480,offset:265,long:450,wide:250,rise:28}
};
function smooth(a,b,v){
 const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
 return t*t*(3-2*t);
}

// Regional midground only. Keep every base vertex whose triangles could
// touch the existing paved/MTB corridor; preserve nearby water too.
export function shapeRegionalRidges({heights,gridSize,worldSize,samples,nearest,protectedLand=()=>false}){
 const step=worldSize/gridSize,half=worldSize*.5,w=gridSize+1,protect=Math.max(29,Math.SQRT2*step+14);
 const influence=new Map(),placed=new Map();
 for(const p of samples){
  const c=tuning[p.segmentId];if(!c||!Number.isFinite(p.x+p.z+p.tx+p.tz))continue;
  const prev=placed.get(p.segmentId)??-Infinity;
  if(p.segmentProgressMeters<180||p.segmentProgressMeters-prev<c.step)continue;
  placed.set(p.segmentId,p.segmentProgressMeters);
  const c0=p.segmentProgressMeters*.0016;
  for(const s of [-1,1]){
   const offset=c.offset*(1+.22*Math.sin(c0+s*1.17));
   const cx=p.x-p.tz*offset*s+p.tx*80,cz=p.z+p.tx*offset*s+p.tz*80;
   const amp=c.rise*(.58+.30*(.5+.5*Math.sin(c0*1.13+s*1.25)))*(s<0?.93:1.04);
   const minX=Math.max(0,Math.floor((cx-c.long+half)/step)),maxX=Math.min(gridSize,Math.ceil((cx+c.long+half)/step));
   const minZ=Math.max(0,Math.floor((cz-c.long+half)/step)),maxZ=Math.min(gridSize,Math.ceil((cz+c.long+half)/step));
   for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){
    const dx=x*step-half-cx,dz=z*step-half-cz,k=z*w+x;
    const u=(dx*p.tx+dz*p.tz)/c.long,v=(-dx*p.tz+dz*p.tx)/c.wide;
    const r=Math.hypot(u,v);
    if(r>=1)continue;
    const broad=1-smooth(.10,1,r);
    const broken=.80+.13*Math.sin(u*6+v*3+c0)+.07*Math.sin(v*10-u*6+s);
    const rise=amp*broad*broken;
    if(rise>(influence.get(k)??0))influence.set(k,rise);
   }
  }
 }
 let changed=0,maxRise=0;
 for(const [k,rise] of influence){
  const x=k%w*step-half,z=Math.floor(k/w)*step-half,h=heights[k];
  if(h<12||protectedLand(x,z))continue;
  const d=nearest(x,z,protect+155)?.d??Infinity;
  const amount=rise*smooth(protect,protect+125,d);
  if(amount>.12){heights[k]=h+amount;changed++;maxRise=Math.max(maxRise,amount);}
 }
 return {changed,maxRise,protect};
}
