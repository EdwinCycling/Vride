// Source geometry keeps its horizontal position; the representative building is
// translated vertically onto the actual virtual rendered ground, never road Z.
export function decodeSellaPositions(encoded){
 const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
 if(bytes.length%36)throw Error('Invalid triangle geometry');
 return Array.from({length:bytes.length/4},(_,i)=>view.getFloat32(i*4,true));
}
const xyKey=(x,z)=>`${Math.round(x*100)},${Math.round(z*100)}`;
// The ordinary source policy is unchanged. Only the exact reviewed BZ sites
// can enter the independently checked near-village corridor.
export function planSellaBuilding(b,input){return planSellaBuildingCore(b,input,36.1);}
export function planSellaNearVillageBuilding(b,input){
 const old=b?.id==='bz-991573d8d277'&&b.sourceId==='1149580+1149614'&&b.packet==='building-719000-5159000.json'&&Number.isFinite(b.sourceAreaM2)&&Math.abs(b.sourceAreaM2-284.34202)<=.001;
 const orange=b?.id==='bz-3d17d17f80c5'&&b.sourceId===1151201&&b.packet==='building-720000-5159000.json'&&Number.isFinite(b.sourceAreaM2)&&Math.abs(b.sourceAreaM2-569.9737895)<=.001;
 if((!old&&!orange)||!Array.isArray(input?.origin)||input.origin.length!==2||!input.origin.every(Number.isFinite)||!Array.isArray(input?.sourceOrigin)||input.sourceOrigin.length!==2||!input.sourceOrigin.every(Number.isFinite)||
    input.origin.some((v,i)=>Math.abs(v-[716527.4756763623,5155429.7860590685][i])>.001)||
    input.sourceOrigin.some((v,i)=>Math.abs(v-input.origin[i])>.001))return null;
 return planSellaBuildingCore(b,input,21.0);
}
function planSellaBuildingCore(b,{sourceOrigin,origin,nearest,ground,clearance},minimumRoadM){
 const wall=typeof b.wall==='string'?decodeSellaPositions(b.wall):b.wall.slice(),roof=typeof b.roof==='string'?decodeSellaPositions(b.roof):b.roof.slice();
 if(!wall.length||!roof.length||wall.length%9||roof.length%9)return null;
 const dx=sourceOrigin[0]-origin[0],dz=origin[1]-sourceOrigin[1],bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,minY:Infinity,maxY:-Infinity};
 for(const a of [wall,roof])for(let i=0;i<a.length;i+=3){a[i]+=dx;a[i+2]+=dz;bounds.minX=Math.min(bounds.minX,a[i]);bounds.maxX=Math.max(bounds.maxX,a[i]);bounds.minZ=Math.min(bounds.minZ,a[i+2]);bounds.maxZ=Math.max(bounds.maxZ,a[i+2]);bounds.minY=Math.min(bounds.minY,a[i+1]);bounds.maxY=Math.max(bounds.maxY,a[i+1]);}
 const center=[(bounds.maxX+bounds.minX)/2,(bounds.maxZ+bounds.minZ)/2],q=nearest(...center,320);
 if(!q||!Number.isFinite(q.segmentProgressMeters))return null;
 const anchorM=q.segmentProgressMeters,anchorDistance=q.d;
 const nx=Math.max(1,Math.ceil((bounds.maxX-bounds.minX)/1.5)),nz=Math.max(1,Math.ceil((bounds.maxZ-bounds.minZ)/1.5));
 if(nx*nz>3500)return null;
 let minGround=Infinity,maxGround=-Infinity,minRoad=Infinity;
 const inspect=(x,z)=>{const y=ground(x,z),d=nearest(x,z,350)?.d??Infinity;if(!Number.isFinite(y)||d<minimumRoadM||!clearance(x,z,2))return false;minGround=Math.min(minGround,y);maxGround=Math.max(maxGround,y);minRoad=Math.min(minRoad,d);return true;};
 for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){let x=bounds.minX+(bounds.maxX-bounds.minX)*i/nx,z=bounds.minZ+(bounds.maxZ-bounds.minZ)*j/nz;if(!inspect(x,z))return null;}
 if(maxGround-minGround>3.5)return null;
 const shift=maxGround-bounds.minY+.03;
 if(bounds.maxY+shift-minGround>25)return null;
 const bottom=new Map();for(let i=0;i<wall.length;i+=3){const k=xyKey(wall[i],wall[i+2]);bottom.set(k,Math.min(bottom.get(k)??Infinity,wall[i+1]));}
 const sourceEdges=new Map();
 for(let i=0;i<wall.length;i+=9)for(let k=0;k<3;k++){
  const a=i+k*3,c=i+((k+1)%3)*3,ax=wall[a],az=wall[a+2],ay=wall[a+1],cx=wall[c],cz=wall[c+2],cy=wall[c+1],ak=xyKey(ax,az),ck=xyKey(cx,cz);
  if(ak===ck||ay-bottom.get(ak)>.02||cy-bottom.get(ck)>.02)continue;
  const id=[ak,ck].sort().join('|');if(sourceEdges.has(id))continue;
  sourceEdges.set(id,[[ax,ay+shift,az],[cx,cy+shift,cz]]);
 }
 const foundation=[],foundationEdges=[];let maxFoundationM=0;
 for(const [a,c] of sourceEdges.values()){
  const count=Math.max(1,Math.ceil(Math.hypot(c[0]-a[0],c[2]-a[2])/.8));let prev=null;
  for(let i=0;i<=count;i++){const t=i/count,p=a.map((x,j)=>x+(c[j]-x)*t),g=ground(p[0],p[2]);if(!Number.isFinite(g)||p[1]<g-1e-6||p[1]-g>3.5)return null;maxFoundationM=Math.max(maxFoundationM,p[1]-g);if(prev){const [w,wg]=prev;foundation.push(w[0],wg-.05,w[2],p[0],g-.05,p[2],p[0],p[1],p[2],w[0],wg-.05,w[2],p[0],p[1],p[2],w[0],w[1],w[2]);foundationEdges.push([w,p]);}prev=[p,g];}
 }
 if(!foundation.length)return null;
 for(const a of [wall,roof])for(let i=1;i<a.length;i+=3)a[i]+=shift;
 return {id:b.id,zone:b.zone,use:b.use,center,bounds,wall,roof,foundation,foundationEdges,maxFoundationM,minRoad:minRoad-1.1,anchorM,anchorDistance,groundRangeM:maxGround-minGround,visualHeightM:bounds.maxY+shift-minGround};
}
export function planSellaPlant(v,{sourceOrigin,origin,nearest,ground,clearance}){
 const x=v.x+sourceOrigin[0]-origin[0],z=v.z+origin[1]-sourceOrigin[1],q=nearest(x,z,310);
 if(!q||q.d<35||q.d>300||!Number.isFinite(q.segmentProgressMeters))return null;
 const minRoad=q.d,anchorM=q.segmentProgressMeters,y=ground(x,z),radius=Math.max(1,v.h*.4);
 const samples=[[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]];
 if(!Number.isFinite(y)||!samples.every(([dx,dz])=>Number.isFinite(ground(x+dx,z+dz))&&clearance(x+dx,z+dz,2)))return null;
 const slope=Math.hypot(ground(x+4,z)-ground(x-4,z),ground(x,z+4)-ground(x,z-4))/8;
 if(slope>.68)return null;
 return {...v,x,y,z,minRoad,anchorM,radius};
}
