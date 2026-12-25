// Local visual-only vertical closure of measured-road renderer edge to the original fine DTM mesh.
// This neither claims a surveyed curb nor adds usable road/terrain surface.
export function sourceEdgeSeam({positions,rowCount,terrainAt,gridOriginX,gridOriginZ,gridStep,maxGapM=.4}={}){
 if(!positions||positions.length!==rowCount*6||rowCount<2||typeof terrainAt!=='function'||!(gridStep>0)||!(maxGapM>0))throw Error('Missing bounded original ribbon and terrain');
 const pos=[],bounds=[],held=[];let maxObservedGapM=0,intervalCount=0;
 function vertex(row,lane){return Array.from(positions.slice(row*6+lane*3,row*6+lane*3+3));}
 const tCuts=(a,b)=>{const hits=[0,1],ax=(a[0]-gridOriginX)/gridStep,az=(a[2]-gridOriginZ)/gridStep,bx=(b[0]-gridOriginX)/gridStep,bz=(b[2]-gridOriginZ)/gridStep;for(const [v,w] of [[ax,bx],[az,bz],[ax+az,bx+bz]]){if(Math.abs(w-v)<1e-10)continue;for(let n=Math.ceil(Math.min(v,w));n<=Math.floor(Math.max(v,w));n++){const t=(n-v)/(w-v);if(t>1e-9&&t<1-1e-9)hits.push(t);}}return [...new Set(hits.map(t=>Math.round(t*1e10)/1e10))].sort((a,b)=>a-b);};
 for(let lane=0;lane<2;lane++)for(let row=1;row<rowCount;row++){
  const a=vertex(row-1,lane),b=vertex(row,lane),cuts=tCuts(a,b),rows=cuts.map(t=>{const p=a.map((v,i)=>v+(b[i]-v)*t),g=terrainAt(p[0],p[2]);return {t,p,g};});
  for(let i=1;i<rows.length;i++){const A=rows[i-1],B=rows[i];if(!Number.isFinite(A.g)||!Number.isFinite(B.g)){held.push({lane,row,reason:'terrain-void'});continue;}const gaps=[A.g-A.p[1],B.g-B.p[1]],span=Math.max(...gaps.map(Math.abs));maxObservedGapM=Math.max(maxObservedGapM,span);if(span>maxGapM){held.push({lane,row,reason:'edge gap exceeds bounded visual limit',gapM:span});continue;}if(span<.001)continue;
   const emit=(a,b)=>{const aa=a.p,bb=b.p,ta=[aa[0],a.g,aa[2]],tb=[bb[0],b.g,bb[2]];pos.push(...aa,...bb,...ta,...bb,...tb,...ta);intervalCount++;};
   if(gaps[0]*gaps[1]<0){const u=gaps[0]/(gaps[0]-gaps[1]),p=A.p.map((v,j)=>v+(B.p[j]-v)*u),mid={p,g:p[1]};emit(A,mid);emit(mid,B);}else emit(A,B);
   bounds.push({lane,row,endpointGapM:gaps});
  }
 }
 const endpointHolds=[0,rowCount-1].flatMap(row=>[0,1].map(lane=>{const p=vertex(row,lane);return {row,lane,gapM:terrainAt(p[0],p[2])-p[1],capAdded:false};}));
 return {positions:new Float32Array(pos),stats:{endpointHolds,visualOnly:true,physicalSupportCertified:false,terrainSourceChanged:false,roadSourceChanged:false,depthTestRequired:true,endCapsAdded:false,sideCount:2,intervalCount,triangleCount:pos.length/9,maxObservedGapM,heldIntervals:held,coveredEdgeIntervals:bounds.length,sourceBoundary:'actual road Float32 edge vertices and original planar DTM grid intersection'}};
}
export function buildSourceEdgeSeam(THREE,options){const product=sourceEdgeSeam(options),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(product.positions,3));g.computeVertexNormals();const mat=new THREE.MeshStandardMaterial({color:0x786d52,roughness:.98,side:THREE.DoubleSide,depthTest:true,depthWrite:true});const mesh=new THREE.Mesh(g,mat);mesh.name='Bounded visual road-edge seam / HOLD';mesh.receiveShadow=true;return {mesh,stats:product.stats};}

