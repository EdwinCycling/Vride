import {localPoint} from './landscape-objects/placement-engine.mjs';

// Derive the physical envelope from the same parameters as Astra's shared kit.
// The gate's arch is overhead; only its two jambs occupy the road plane.
export function stradeNativeParts(spec){
  if(!spec||!['porta','facade','casale','barn','yardGate','olive','vine'].includes(spec.kind))
    throw Error('Onbekend type uit de Strade-bibliotheek');
  if(['facade','casale','barn'].includes(spec.kind)){
    if(!Array.isArray(spec.ring)||spec.ring.length<3||
      !spec.ring.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))throw Error('Lokale contour vereist');
    const xs=spec.ring.map(p=>p[0]),zs=spec.ring.map(p=>p[1]);
    return [{x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,
      widthM:Math.max(...xs)-Math.min(...xs),depthM:Math.max(...zs)-Math.min(...zs)}];
  }
  if(spec.kind==='porta'){
    const {width,opening,depth}=spec,w=(width-opening)/2;
    if(![width,opening,depth,w].every(Number.isFinite)||opening<=0||depth<=0||w<.8)throw Error('Ongeldige poortmaten');
    return [-1,1].map(s=>({x:s*(opening+w)/2,z:0,widthM:w,depthM:depth}));
  }
  if(spec.kind==='yardGate'){
    if(!Number.isFinite(spec.opening)||spec.opening<2)throw Error('Ongeldige erfpoort');
    return [-1,1].map(s=>({x:s*(spec.opening/2+.32),z:0,widthM:.64,depthM:.64}));
  }
  if(![spec.width,spec.depth].every(Number.isFinite)||spec.width<=0||spec.depth<=0)throw Error('Ongeldige plantmaten');
  return [{x:0,z:0,widthM:spec.width,depthM:spec.depth}];
}

export function nativeStradeSpec(site,ground){
  const frame={x:site.x,z:site.z,yaw:site.yaw};
  return {...site.spec,height:site.heightM,id:site.id,source:site.modelSource,grade:x=>{
    const p=localPoint(frame,x,0);return ground(p.x,p.z)-site.y;
  }};
}
