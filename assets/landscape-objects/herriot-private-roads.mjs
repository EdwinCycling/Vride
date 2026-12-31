import {localPoint,overlaps} from './placement-engine.mjs';
import {sourceSampler} from './placement-context.mjs';

// Authored private property approaches already present in the physical pad source.
// These are a material layer only: no route edge, junction, collision or riding input.
const PILOTS=Object.freeze([
 ['herriot-market-road','market-yard-farmhouse',2.4],
 ['herriot-market-road','market-yard-field-barn',2.2],
 ['herriot-upper-dale','upper-manor-hall',2.6],
 ['herriot-dales-road','darrowby-outskirts-barn',2.4],
]);
const WENSLEY_PILOT=Object.freeze(["herriot-wensleydale","wensley-field-barn",2.2]);
const finite=(...v)=>v.every(Number.isFinite);
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(p,q,t)=>({x:lerp(p.x,q.x,t),z:lerp(p.z,q.z,t)});
const key=(segment,anchor)=>JSON.stringify([segment,anchor]);
const MAX_GRADE=.18,MAX_CROSSFALL=.14,MAX_EDGE_LIP=.15,STEP=.22,SURFACE_OFFSET=.018;

// env.ground = rendered terrain, roadDistance = exact outer road/apron clearance,
// roadSurfaceY = actual nearest physical road-edge height, obstacleAt = scene probe,
// index = shared existing planner reservation index. Missing proof always rejects.
export function planHerriotPrivateRoads({samples=[],pads=[],owners=[],manifest,env,ownerAllowlist=null,mouthStationByOwner={}}) {
 const out=[],decisions=[];
 const at=sourceSampler(samples),assets=new Map((manifest?.assets??[]).map(a=>[a.id,a]));
 for(const [segment,anchor,width] of (ownerAllowlist?.includes(key(WENSLEY_PILOT[0],WENSLEY_PILOT[1]))?[...PILOTS,WENSLEY_PILOT]:PILOTS)){
  const ownerId=key(segment,anchor);if(ownerAllowlist&&!ownerAllowlist.includes(ownerId))continue;
  const reject=(reason,evidence)=>decisions.push({kind:'herriot-private-road',ownerId,ok:false,reason,...(evidence?{evidence}:{})});
  if(!env?.index?.query||!env?.index?.reserve||!['ground','roadDistance','roadSurfaceY','water','obstacleAt'].every(k=>typeof env[k]==='function')){reject('missing physical evidence');continue;}
  const owner=owners.find(o=>o.objectId===ownerId),pad=pads.find(p=>p.anchor===anchor&&(p.segment===segment||(!p.segment&&p.group==='darrowby'&&segment==='herriot-dales-road'))),asset=assets.get(owner?.assetId);
  if(!owner||!pad?.access||!asset||owner.kind!=='herriot'||asset.category!=='building'){reject('existing building owner not approved');continue;}
  const failures=[];let placed=false;
  const fixed=mouthStationByOwner[ownerId];
  for(const delta of Number.isFinite(fixed)?[fixed-owner.station]:[0,-1.5,1.5,-3,3,-4.5,4.5]){
  const failure=(reason,evidence)=>failures.push({delta,reason,...(evidence?{evidence}:{})});
  const road=at(segment,owner.station+delta),end=localPoint(owner,0,asset.max[2]+2.2);
  if(!road||!finite(road.x,road.y,road.z,end.x,end.z)||Math.hypot(end.x-road.x,end.z-road.z)<4){failure('missing physical entrance');continue;}
  const dx=end.x-road.x,dz=end.z-road.z,L=Math.hypot(dx,dz),nx=-dz/L,nz=dx/L;
  const cross=Math.ceil(width/.22),ends=[],starts=[];let maxMouthLip=0,maxGrade=0,maxCrossfall=0,maxTriangleError=0,mouthEvidence=null;
  // Match every lateral line to the actual road boundary instead of creating a
  // flat rectangular apron under/over the rideable road surface.
  for(let j=0;j<=cross;j++){
   const v=(j/cross-.5)*width,p={x:road.x+nx*v,z:road.z+nz*v},q={x:end.x+nx*v,z:end.z+nz*v};
   if(!(env.roadDistance(p.x,p.z)<=.025)||!(env.roadDistance(q.x,q.z)>1.5))break;
   let lo=0,hi=1;for(let i=0;i<24;i++){const t=(lo+hi)/2,r=mix(p,q,t);if(env.roadDistance(r.x,r.z)<.06)lo=t;else hi=t;}
   const a=mix(p,q,hi),b=env.ground(a.x,a.z),h=env.roadSurfaceY(a.x,a.z,road,segment);
   if(!finite(b,h)||Math.abs(b-h)>MAX_EDGE_LIP||env.roadDistance(a.x,a.z)>.09){mouthEvidence={j,x:a.x,z:a.z,ground:b,road:h,lip:Math.abs(b-h),clearance:env.roadDistance(a.x,a.z)};break;}
   maxMouthLip=Math.max(maxMouthLip,Math.abs(b-h));starts.push(a);ends.push(q);
  }
  if(starts.length!==cross+1){failure('unverified road mouth / grade lip',mouthEvidence);continue;}
  const length=Math.max(...starts.map((a,j)=>Math.hypot(ends[j].x-a.x,ends[j].z-a.z))),n=Math.ceil(length/STEP),rows=[],newReservations=[];
  let bad=null,evidence=null;
  const probe=p=>{const y=env.ground(p.x,p.z);if(!finite(y)||!finite(env.roadDistance(p.x,p.z))||env.roadDistance(p.x,p.z)<.024||env.water(p.x,p.z)!==false||env.obstacleAt(p.x,p.z,y+.045,y+.55,y)!==false)return null;return {...p,y};};
  for(let i=0;i<=n&&!bad;i++){
   const row=[];
   for(let j=0;j<=cross;j++){
    const p=probe(mix(starts[j],ends[j],i/n));if(!p){bad='terrain/road/water/obstacle';break;}
    const prev=rows.at(-1)?.[j],side=row.at(-1);
    if(prev&&Math.abs(p.y-prev.y)>MAX_GRADE*Math.hypot(p.x-prev.x,p.z-prev.z)+.0005){bad='longitudinal grade';evidence={row:i,lateral:j,grade:Math.abs(p.y-prev.y)/Math.hypot(p.x-prev.x,p.z-prev.z),from:prev,to:p};break;}
    if(side&&Math.abs(p.y-side.y)>MAX_CROSSFALL*Math.hypot(p.x-side.x,p.z-side.z)+.0005){bad='crossfall';evidence={row:i,lateral:j,grade:Math.abs(p.y-side.y)/Math.hypot(p.x-side.x,p.z-side.z),from:side,to:p};break;}
    if(prev)maxGrade=Math.max(maxGrade,Math.abs(p.y-prev.y)/Math.hypot(p.x-prev.x,p.z-prev.z));if(side)maxCrossfall=Math.max(maxCrossfall,Math.abs(p.y-side.y)/Math.hypot(p.x-side.x,p.z-side.z));row.push(p);
   }
   if(!bad)rows.push(row);
  }
  if(bad){failure(bad,evidence);continue;}
  // Audit triangle centres and each local swept envelope. Only the matching
  // owner's pre-reserved ACCESS corridor may be painted; no model is erased.
  for(let i=1;i<rows.length&&!bad;i++){
   const a=rows[i-1],b=rows[i],yaw=Math.atan2(dx,dz),c=Math.cos(yaw),s=Math.sin(yaw),u=[...a,...b].map(p=>c*p.x-s*p.z),v=[...a,...b].map(p=>s*p.x+c*p.z),u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v),uc=(u0+u1)/2,vc=(v0+v1)/2;
   const res={x:c*uc+s*vc,z:-s*uc+c*vc,yaw,width:u1-u0+.05,depth:v1-v0+.05,kind:'herriot-private-road',owner:ownerId};
   const conflict=env.index.query(res,.10).find(o=>!(o.kind==='herriot-access'&&o.owner===ownerId)&&overlaps(res,o,.10));if(conflict){bad='existing owner envelope';evidence={row:i,rows:rows.length,res,conflict};break;}
   newReservations.push(res);
   for(let j=1;j<=cross&&!bad;j++)for(const tri of [[a[j-1],a[j],b[j-1]],[a[j],b[j],b[j-1]]]){
    const p=probe({x:tri.reduce((s,v)=>s+v.x,0)/3,z:tri.reduce((s,v)=>s+v.z,0)/3});
    const y=tri.reduce((s,v)=>s+v.y,0)/3;
    if(!p||Math.abs(p.y-y)>.015){bad='triangle ground contact';break;}maxTriangleError=Math.max(maxTriangleError,Math.abs(p.y-y));
   }
  }
  if(bad){failure(bad,evidence);continue;}
  newReservations.forEach(r=>env.index.reserve(r));
  out.push({id:'private-road:'+ownerId,ownerId,segment,station:owner.station,mouthStation:owner.station+delta,width,length,rows,metrics:{maxMouthLip,maxGrade,maxCrossfall,maxTriangleError},visualOnly:true});decisions.push({kind:'herriot-private-road',ownerId,ok:true,reason:'approved'});placed=true;break;
  }
  if(!placed)reject(failures[0]?.reason??'no safe approach',{alternatives:failures});
 }
 return {items:out,decisions};
}

// Mount after all plans, sharing just one subtle procedural gravel material.
// The unlit alpha fringe blends into the actual terrain instead of a hard curb.
export function mountHerriotPrivateRoads(T,scene,items=[]){
 const group=new T.Group();group.name='Herriot private property ways (visual only)';group.userData.visualOnly=true;
 const w=48,h=64,rgba=new Uint8Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const n=((Math.imul(i+11,73856093)^Math.imul(j+13,19349663))>>>0)%15-7,u=i/(w-1),edge=Math.min(u,1-u),t=Math.min(1,edge/.17),fade=t*t*(3-2*t),rut=Math.exp(-(((u-.29)/.09)**2))+Math.exp(-(((u-.71)/.09)**2)),k=(j*w+i)*4;
  rgba[k]=147+n-rut*11;rgba[k+1]=130+n-rut*8;rgba[k+2]=104+n-rut*5;rgba[k+3]=Math.round(220*fade);
 }
 const texture=new T.DataTexture(rgba,w,h,T.RGBAFormat);texture.wrapS=T.ClampToEdgeWrapping;texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
 const material=new T.MeshStandardMaterial({map:texture,roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.DoubleSide,vertexColors:true});
 for(const p of items){
  if(!p.visualOnly||!p.rows?.length)continue;const positions=[],uv=[],rgba=[],indices=[],n=p.rows.length,c=p.rows[0].length;
  for(let i=0;i<n;i++)for(let j=0;j<c;j++){const v=p.rows[i][j];positions.push(v.x,v.y+SURFACE_OFFSET,v.z);uv.push(j/(c-1),i/(n-1)*p.length/2.5);rgba.push(1,1,1,Math.min(1,.4+i/(n-1)*p.length/.8,(1-i/(n-1))*p.length/1.8));if(i&&j){const k=i*c+j;indices.push(k-c-1,k-c,k-1,k-c,k,k-1);}}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,material);mesh.name=p.id;mesh.userData.visualOnly=true;mesh.userData.privateRoadOwner=p.ownerId;mesh.receiveShadow=true;group.add(mesh);
 }
 scene.add(group);
 return {group,dispose(){group.removeFromParent();for(const mesh of group.children)mesh.geometry.dispose();material.dispose();texture.dispose();}};
}
