// Shared metre-space geometry for all roadside planners. Coordinates are physical
// world coordinates, so opposite directions and adjacent source edges share space.
// The caller computes planKey once when the itinerary/goal/source window changes.
// Keep the runtime and native-tile stream on that same identity, not merely lap count.
export function placementConfigIdentity(config){
  if(!config)return '';
  return JSON.stringify([config.version??'',config.routeId,config.direction,config.variant,config.season,
    config.laps,config.goalEnabled??true,config.repeatLength??0,config.planKey??'']);
}
export function stableHash(value) {
  let h=2166136261;
  for(const c of String(value)) h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return h;
}
export function localPoint(frame,x,z) {
  const c=Math.cos(frame.yaw),s=Math.sin(frame.yaw);
  return {x:frame.x+c*x+s*z,z:frame.z-s*x+c*z};
}
export function overlaps(a,b,padding=.12) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const axes=f=>[[Math.cos(f.yaw),-Math.sin(f.yaw)],[Math.sin(f.yaw),Math.cos(f.yaw)]];
  const aa=axes(a),bb=axes(b);
  const radius=(f,v,ax)=>Math.abs(v[0]*ax[0]+v[1]*ax[1])*f.width/2+
    Math.abs(v[0]*ax[1]-v[1]*ax[0])*f.depth/2;
  return [...aa,...bb].every(v=>Math.abs(dx*v[0]+dz*v[1])<=radius(a,v,aa[0])+radius(b,v,bb[0])+padding);
}
export class ObjectIndex {
  constructor(cell=32){this.cell=cell;this.cells=new Map();this.items=[];}
  keys(b,pad=0){
    const r=Math.hypot(b.width,b.depth)/2+pad,out=[];
    for(let i=Math.floor((b.x-r)/this.cell);i<=Math.floor((b.x+r)/this.cell);i++)
      for(let j=Math.floor((b.z-r)/this.cell);j<=Math.floor((b.z+r)/this.cell);j++)out.push(`${i},${j}`);
    return out;
  }
  query(b,pad=0){const found=new Set();for(const key of this.keys(b,pad))for(const item of this.cells.get(key)||[])found.add(item);return [...found];}
  conflict(b,pad=.12){return this.query(b,pad).find(a=>overlaps(a,b,pad))||null;}
  reserve(b){
    if(![b.x,b.z,b.width,b.depth,b.yaw].every(Number.isFinite)||b.width<=0||b.depth<=0)throw Error('Invalid reservation');
    const item={...b};this.items.push(item);
    for(const key of this.keys(item)){if(!this.cells.has(key))this.cells.set(key,[]);this.cells.get(key).push(item);}
    return item;
  }
}
// Fit a shallow support plane to the four corners. This permits barriers and
// gates on graded roads while still rejecting irregular or steep ground.
export function supportPlane(frame,width,depth,ground,maxGrade=.18){
  const h=[];
  for(const z of [-depth/2,depth/2])for(const x of [-width/2,width/2]){
    const p=localPoint(frame,x,z);h.push(ground(p.x,p.z));
  }
  if(!h.every(Number.isFinite))return null;
  const x=(h[1]+h[3]-h[0]-h[2])/(2*width),z=(h[2]+h[3]-h[0]-h[1])/(2*depth);
  return Math.hypot(x,z)<=maxGrade?{x:frame.x,z:frame.z,yaw:frame.yaw,slopeX:x,slopeZ:z}:null;
}
function planeOffset(x,z,p){
  if(!p)return 0;
  const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return (c*dx-s*dz)*p.slopeX+(s*dx+c*dz)*p.slopeZ;
}
// Every probe uses rendered ground and continuous road clearance. Missing evidence
// rejects a site. obstacleAt tests existing solid geometry and protected paths.
export function measurePlacement(frame,spec,env,{road=true,relief=.12,sight=[],ignore=null,align=false,plane=null}={}) {
  const reject=reason=>({ok:false,reason});
  if(![frame.x,frame.z,frame.yaw,spec.width,spec.depth,spec.height].every(Number.isFinite)||
     !env||!['ground','roadDistance','obstacleAt'].every(k=>typeof env[k]==='function'))return reject('missing geometry');
  if(env.index?.conflict({...frame,...spec},.2))return reject('reserved');
  if(align&&!plane){plane=supportPlane(frame,spec.width,spec.depth,env.ground);if(!plane)return reject("terrain grade");}
  let low=Infinity,high=-Infinity;
  const nx=Math.max(2,Math.ceil(spec.width/.5)),nz=Math.max(2,Math.ceil(spec.depth/.5));
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    const p=localPoint(frame,(i/nx-.5)*spec.width,(j/nz-.5)*spec.depth),y=env.ground(p.x,p.z);
    if(!Number.isFinite(y))return reject('ground unavailable');
    if(env.water?.(p.x,p.z))return reject('water');
    const distance=env.roadDistance(p.x,p.z);
    if(road&&(!Number.isFinite(distance)||distance<(env.walkMargin??1.5)))return reject('road or walking clearance');
    if(env.obstacleAt(p.x,p.z,y+.08,y+spec.height,ignore)!==false)return reject('existing object or path');
    const level=y-planeOffset(p.x,p.z,plane);
    low=Math.min(low,level);high=Math.max(high,level);
    if(high-low>relief)return reject('terrain relief');
  }
  // Sample the approaches and the object face, with ground and obstruction checks.
  for(const origin of sight){
    if(![origin.x,origin.y,origin.z].every(Number.isFinite))return reject('sight unavailable');
    const target={x:frame.x,y:high+planeOffset(frame.x,frame.z,plane)+spec.height*.67,z:frame.z};
    const n=Math.max(2,Math.ceil(Math.hypot(target.x-origin.x,target.z-origin.z)/2));
    for(let k=1;k<n;k++){
      const t=k/n,x=origin.x+(target.x-origin.x)*t,z=origin.z+(target.z-origin.z)*t,y=origin.y+(target.y-origin.y)*t;
      const ground=env.ground(x,z);
      if(!Number.isFinite(ground)||ground>y-.06||env.obstacleAt(x,z,y-.08,y+.08,ignore)!==false)return reject('sightline');
    }
  }
  return {ok:true,y:high+planeOffset(frame.x,frame.z,plane)+.015,baseY:high+.015,relief:high-low,
    ...(plane?{tilt:{x:plane.slopeX,z:plane.slopeZ}}:{})};
}
export function placeMeasured(kind,frame,spec,env,options={}){
  const m=measurePlacement(frame,spec,env,options);
  if(!m.ok)return m;
  const {x,z,yaw}=frame;
  const item=env.index.reserve({x,z,yaw,...spec,...m,kind,...(options.meta||{})});
  return {ok:true,item};
}
export function placementSeed(segment,kind,station,side){
  return stableHash(`${segment}|${kind}|${Math.round(station*10)}|${side}`);
}
// Metadata follows every batched mesh, including after a streamed group is rebuilt.
export function placementIdentity(p){
  const physical=[p.segment??p.routeId??'local',p.kind,Math.round(p.x*10),Math.round(p.z*10)].join(':');
  const objectId=p.objectId??physical;
  const finishId=p.finishId??(p.event==='finish'?`${p.routeId}:finish`:null);
  return {objectId,finishId,animationSeed:p.animationSeed??stableHash(objectId)};
}
export function tagPlacement(root,p){
  const identity=placementIdentity(p);
  root.traverse(o=>{
    const finishId=o.userData.finishId??identity.finishId;
    Object.assign(o.userData,identity,{objectId:o.userData.objectId??identity.objectId,
      animationSeed:o.userData.animationSeed??identity.animationSeed,finishId});
  });
  return root;
}
