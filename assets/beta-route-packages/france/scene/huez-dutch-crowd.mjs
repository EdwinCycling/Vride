// Authored Dutch cycling crowd at the official Saint-Ferréol road anchor. Placement
// is constrained by actual native at-grade road, rendered terrain and mapped footprints;
// spectators are fictional scenery, not surveyed people or an observed event.
const rand=(i)=>{let x=Math.imul(i+1,0x9e3779b1);x^=x>>>16;x=Math.imul(x,0x85ebca6b);x^=x>>>13;return (x>>>0)/4294967296};
function contains(p,ring){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function distanceToRing([x,z],ring){let best=Infinity;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/Math.max(dx*dx+dz*dz,1e-10)));best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));}return best;}
export function dutchBendCrowdPlan({route,landmark,terrainAt,clearanceAt,buildings=[],maxCount=436}){
 if(!landmark||landmark.id!=='eglise-saint-ferreol-virage-7'||!route||typeof terrainAt!=='function'||typeof clearanceAt!=='function'||!Number.isInteger(maxCount)||maxCount<1||maxCount>436)return {anchorM:null,actors:[],flags:[]};
 const anchorM=route.direction==='reverse'?route.length-landmark.forwardStationM:landmark.forwardStationM;
 if(anchorM<0||anchorM>route.length)return {anchorM:null,actors:[],flags:[]};
 const at=s=>{const row=route.rowAt(Math.max(0,Math.min(route.length,s))),i=Math.floor(row),j=Math.min(i+1,route.road.length-1),t=row-i,a=route.road[i],b=route.road[j];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];};
 const [oe,on]=route.originL93,center=at(anchorM),rings=buildings.flatMap(b=>b.footprintL93?.[0]?.[0]?.length? [b.footprintL93[0][0].map(([e,n])=>[e-oe,on-n])]:[]).filter(r=>r.some(([x,z])=>Math.hypot(x-center[0],z-center[2])<350));
 const candidates=[],start=Math.max(0,anchorM-185),end=Math.min(route.length,anchorM+185);let count=0;
 for(let s=start;s<=end;s+=2.2){const sample=route.profile[Math.round(route.rowAt(s))];if(sample?.position!=='0'||!['official_linked_road_z','official_local_exact_axis_road_z'].includes(sample.source_class))continue;const a=at(s-1),b=at(s+1),p=at(s),len=Math.hypot(b[0]-a[0],b[2]-a[2]);if(len<.1)continue;const tx=(b[0]-a[0])/len,tz=(b[2]-a[2])/len;
  for(const side of [-1,1])for(const offset of [5.8,7.6,9.4,11.2]){const n=count++,jitter=(rand(n)-.5)*.8,x=p[0]-tz*side*offset+tx*jitter,z=p[2]+tx*side*offset+tz*jitter,y=terrainAt(x,z);if(!Number.isFinite(y)||Math.abs(y-p[1])>1.8||clearanceAt(x,z)<4.75)continue;
   if(![[-.4,0],[.4,0],[0,-.4],[0,.4]].every(([dx,dz])=>{const h=terrainAt(x+dx,z+dz);return Number.isFinite(h)&&Math.abs(h-y)<.32;}))continue;
   if(rings.some(r=>contains([x,z],r)||distanceToRing([x,z],r)<.9))continue;
   const yaw=Math.atan2(p[0]-x,p[2]-z),u=.92+rand(n)*.19,c=Math.cos(yaw),sn=Math.sin(yaw);
   const footGround=[-1,1].map(side=>terrainAt(x+c*side*.115*u+sn*.045*u,z-sn*side*.115*u+c*.045*u));if(!footGround.every(Number.isFinite))continue;
   candidates.push({x,y,z,stationM:s,side,offset,yaw,seed:n,footGround});
  }
 }
 // Nearest to the official Dutch bend first; all placement still source-gated.
 candidates.sort((a,b)=>Math.abs(a.stationM-anchorM)-Math.abs(b.stationM-anchorM)||a.offset-b.offset||a.seed-b.seed);
 const actors=[];for(const p of candidates){if(actors.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.83))continue;actors.push(p);if(actors.length>=maxCount)break;}
 const flagCount=Math.min(21,Math.floor(actors.length/12)),flags=Array.from({length:flagCount},(_,i)=>actors[Math.min(actors.length-1,Math.floor((i+.5)*actors.length/flagCount))]);
 return {anchorM,actors,flags,visualOnly:true,collision:false,authoredCrowd:true};
}
// Reuse existing Rocketbox avatar geometry, checking the actual lowest shoe vertices
// against the same source terrain as the authored anchor. No pose/foot IK invented.
export function groundDetailedCrowdActor(THREE,model,p,terrainAt){
 if(typeof terrainAt!=='function'||!model?.body||!Number.isFinite(p.y)||!Array.isArray(p.footGround)||!p.footGround.every(Number.isFinite)||p.offset<6)return null;
 const body=model.body;body.position.set(p.x,p.y,p.z);body.rotation.y=p.yaw;body.updateMatrixWorld(true);const v=new THREE.Vector3();let minY=Infinity,rad=0;const points=[];body.traverse(o=>{if(!o.isMesh||o.visible===false||!o.geometry?.attributes?.position)return;const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){if(typeof o.getVertexPosition==='function')o.getVertexPosition(i,v);else v.fromBufferAttribute(a,i);v.applyMatrix4(o.matrixWorld);if(!Number.isFinite(v.y))continue;minY=Math.min(minY,v.y);rad=Math.max(rad,Math.hypot(v.x-p.x,v.z-p.z));points.push([v.x,v.y,v.z]);}});if(!Number.isFinite(minY)||rad>.95||p.offset-rad<5)return null;const feet=points.filter(v=>v[1]<=minY+.055).map(v=>({y:v[1],ground:terrainAt(v[0],v[2])}));if(feet.length<4||feet.some(q=>!Number.isFinite(q.ground)))return null;const deltas=feet.map(q=>q.ground-q.y).sort((a,b)=>a-b),shift=deltas[Math.floor(deltas.length/2)];if(!Number.isFinite(shift)||Math.abs(shift)>.25)return null;const maxGap=Math.max(...deltas.map(d=>shift-d)),maxBurial=Math.max(...deltas.map(d=>d-shift));if(maxGap>.12||maxBurial>.12)return null;body.position.y=p.y+shift;body.updateMatrixWorld(true);return {samples:feet.length,maxGapM:maxGap,maxBurialM:maxBurial,rootAdjustmentM:shift,actualRoadMarginM:p.offset-rad,visualOnly:true};
}
export function mountDutchBendCrowd(THREE,scene,plan){
 const group=new THREE.Group();group.name='Authored crowd — Dutch bend 7';scene.add(group);const n=plan.actors.length,mat=new THREE.MeshStandardMaterial({roughness:.88});
 const bodyGeo=new THREE.CapsuleGeometry(.23,.44,3,7),headGeo=new THREE.SphereGeometry(.13,9,7),limbGeo=new THREE.CapsuleGeometry(.068,.37,2,6),shoeGeo=new THREE.BoxGeometry(.145,.095,.25),flagGeo=new THREE.PlaneGeometry(.72,.15),poleGeo=new THREE.CylinderGeometry(.018,.018,2.7,6);
 const body=new THREE.InstancedMesh(bodyGeo,mat,n),heads=new THREE.InstancedMesh(headGeo,mat,n),legs=new THREE.InstancedMesh(limbGeo,mat,n*2),arms=new THREE.InstancedMesh(limbGeo,mat,n*2),shoes=new THREE.InstancedMesh(shoeGeo,mat,n*2),poles=new THREE.InstancedMesh(poleGeo,mat,plan.flags.length),flags=new THREE.InstancedMesh(flagGeo,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.9}),plan.flags.length*3);
 legs.name="grounded spectator legs";shoes.name="grounded spectator shoes";
 for(const o of [body,heads,legs,arms,shoes,poles,flags]){o.castShadow=true;o.receiveShadow=true;group.add(o);}
 const q=new THREE.Quaternion(),m=new THREE.Matrix4(),axis=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1),armRotation=new THREE.Quaternion();const color=new THREE.Color();
 function put(mesh,i,x,y,z,yaw,scale=one,tilt=0){q.setFromAxisAngle(axis,yaw);if(tilt)q.multiply(armRotation.setFromAxisAngle(new THREE.Vector3(0,0,1),tilt));m.compose(new THREE.Vector3(x,y,z),q,scale);mesh.setMatrixAt(i,m);}
 const palette=[0xef6a21,0xf17c24,0xff9500,0x314d6c,0xa5adbc,0xe6e1d6,0x467c62],skin=[0xefd2b9,0xc68a62,0x96674a];
 const placeActor=(p,i)=>{const u=.92+rand(p.seed)*.19,c=Math.cos(p.yaw),s=Math.sin(p.yaw);put(body,i,p.x,p.y+1.12*u,p.z,p.yaw,new THREE.Vector3(u,u,u));body.setColorAt(i,color.setHex(palette[Math.floor(rand(p.seed+101)*palette.length)]));put(heads,i,p.x,p.y+1.61*u,p.z,p.yaw,new THREE.Vector3(u,u,u));heads.setColorAt(i,color.setHex(skin[Math.floor(rand(p.seed+131)*skin.length)]));for(const side of [-1,1]){const id=i*2+(side===1?1:0);const lx=p.x+c*side*.115*u,lz=p.z-s*side*.115*u,ground=p.footGround?.[side===1?1:0]??p.y,shoeTop=ground+.095*u,legBottom=shoeTop-.015*u,legTop=p.y+.79*u;put(shoes,id,lx+s*.045*u,ground+.0475*u,lz+c*.045*u,p.yaw,new THREE.Vector3(u,u,u));shoes.setColorAt(id,color.setHex(0x292a29));put(legs,id,lx,(legBottom+legTop)/2,lz,p.yaw,new THREE.Vector3(u,(legTop-legBottom)/.506,u));legs.setColorAt(id,color.setHex(0x263344));const wave=rand(p.seed+side+51)>.52;
 put(arms,id,p.x+c*side*.31*u,p.y+(wave?1.52:1.04)*u,p.z-s*side*.31*u,p.yaw,new THREE.Vector3(u,u,u),wave?side*.9:side*-.15);arms.setColorAt(id,color.setHex(skin[i%skin.length]));}};plan.actors.forEach(placeActor);
 plan.flags.forEach((p,i)=>{const yaw=p.yaw+.55;put(poles,i,p.x,p.y+1.35,p.z,yaw);poles.setColorAt(i,color.setHex(0xa6a7a5));for(let k=0;k<3;k++){put(flags,i*3+k,p.x+.38*Math.cos(yaw),p.y+2.55-k*.15,p.z-.38*Math.sin(yaw),yaw);flags.setColorAt(i*3+k,color.setHex([0xae1c28,0xffffff,0x21468b][k]));}});
 for(const o of [body,heads,legs,arms,shoes,poles,flags]){o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;o.computeBoundingSphere();}
 const richGroup=new THREE.Group(),richActors=new Map(),available={clap:[],wave:[]};group.add(richGroup);
 const stats={people:n,flags:plan.flags.length,highDetailPeople:0,groundedFallbackShoes:2*n,richFootContacts:0,richMaxGapM:0,richMaxBurialM:0,richMinRoadMarginM:null,richRejected:0,richNearestCandidateCount:0,richNearestSelectedCount:0,richNearestDistanceM:null,richFarthestDistanceM:null,visualOnly:true,collision:false,authored:true};
 let richManager=null,lastRichStation=Infinity,lastGroundTime=-Infinity,lastCameraPoint=null,lastNearest=[];
 function hide(i){m.makeScale(0,0,0);body.setMatrixAt(i,m);heads.setMatrixAt(i,m);for(let j=0;j<2;j++){legs.setMatrixAt(i*2+j,m);arms.setMatrixAt(i*2+j,m);shoes.setMatrixAt(i*2+j,m);}}
 // Only the interchangeable legacy animations belong in the pose pool.
 function release(kind,model){
  model.body.visible=false;
  if(model.body.userData.spectator)richGroup.remove(model.body);
  else available[kind].push(model);
 }
 function drop(i){const q=richActors.get(i);if(!q)return;release(q.kind,q.model);richActors.delete(i);placeActor(plan.actors[i],i);}
 function updateNearby(station,detailed,cameraPoint=null){
  if(richManager!==detailed)for(const i of [...richActors.keys()])drop(i);
  richManager=detailed;lastRichStation=station;if(cameraPoint&&[cameraPoint.x,cameraPoint.z,cameraPoint.dx,cameraPoint.dz].every(Number.isFinite)&&Math.hypot(cameraPoint.dx,cameraPoint.dz)>.01)lastCameraPoint=cameraPoint;const cam=lastCameraPoint;
  const nearest=detailed?plan.actors.map((p,i)=>{const dist=p.stationM-station,cameraDistance=cam?Math.hypot(p.x-cam.x,p.z-cam.z):Math.hypot(dist,p.offset),viewCos=cam?((p.x-cam.x)*cam.dx+(p.z-cam.z)*cam.dz)/(Math.max(.001,cameraDistance)*Math.hypot(cam.dx,cam.dz)):1;return {p,i,dist,cameraDistance,viewCos};}).filter(q=>cam?q.cameraDistance<55&&q.viewCos>=-.10:q.dist>=-8&&q.dist<55).sort((a,b)=>a.cameraDistance-b.cameraDistance).slice(0,18):[];lastNearest=nearest;
  const want=new Set(nearest.map(q=>q.i));for(const i of [...richActors.keys()])if(!want.has(i))drop(i);
  for(const {p,i} of nearest){if(richActors.has(i))continue;const kind=i%2?'wave':'clap',model=detailed.mountFan?.(p.seed)??available[kind].pop()??detailed.mount(kind);if(!model)continue;
   model.body.visible=true;if(model.body.parent!==richGroup)richGroup.add(model.body);model.animate(rand(p.seed)*2,.5);const audit=groundDetailedCrowdActor(THREE,model,p,plan.terrainAt);if(!audit){release(kind,model);stats.richRejected++;continue;}richActors.set(i,{model,origin:p,kind,audit});hide(i);
  }
  refreshStats();
 }
 function refreshStats(){const audits=[...richActors.values()].map(q=>q.audit);stats.highDetailPeople=audits.length;stats.groundedFallbackShoes=2*(n-audits.length);stats.richFootContacts=audits.reduce((a,q)=>a+q.samples,0);stats.richMaxGapM=Math.max(0,...audits.map(q=>q.maxGapM));stats.richMaxBurialM=Math.max(0,...audits.map(q=>q.maxBurialM));stats.richMinRoadMarginM=audits.length?Math.min(...audits.map(q=>q.actualRoadMarginM)):null;const selected=lastNearest.filter(q=>richActors.has(q.i));stats.richNearestCandidateCount=lastNearest.length;stats.richNearestSelectedCount=selected.length;stats.richNearestDistanceM=selected.length?Math.min(...selected.map(q=>q.cameraDistance)):null;stats.richFarthestDistanceM=selected.length?Math.max(...selected.map(q=>q.cameraDistance)):null;for(const o of [body,heads,legs,arms,shoes])o.instanceMatrix.needsUpdate=true;} return {group,stats,updateNearby,animate(time,station){if(richManager&&Math.abs(station-lastRichStation)>8)updateNearby(station,richManager,lastCameraPoint);const groundNow=Math.abs(time-lastGroundTime)>.5;if(groundNow)lastGroundTime=time;for(const [i,q] of richActors){q.model.animate(time+rand(q.origin.seed)*6,Math.max(0,1-Math.abs(q.origin.stationM-station)/23));if(groundNow){const audit=groundDetailedCrowdActor(THREE,q.model,q.origin,plan.terrainAt);if(audit)q.audit=audit;else{drop(i);stats.richRejected++;}}}if(groundNow)refreshStats();},dispose(){for(const i of [...richActors.keys()])drop(i);for(const q of [...available.clap,...available.wave]){richGroup.remove(q.body);q.dispose?.();}scene.remove(group);for(const g of [bodyGeo,headGeo,limbGeo,shoeGeo,flagGeo,poleGeo])g.dispose();mat.dispose();flags.material.dispose();}};
}
