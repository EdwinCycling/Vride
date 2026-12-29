import {createRailwayKit} from '../landscape-objects/railway-kit.mjs';
import {createRailwayTunnelKit} from '../landscape-objects/railway-tunnel.mjs';
// The metre-gauge railway follows the mapped track. Heights are in metres.
export function makeRailStations(segments) {
  const stations=[];
  let distance=0;
  for(const segment of segments){
    for(const point of segment.points){
      const last=stations.at(-1);
      const delta=last?Math.hypot(point[0]-last.x,point[1]-last.z):0;
      if(last&&delta<.01){last.tunnel=!!segment.tunnel;continue;}
      if(last&&delta>100)throw Error('Onderbreking in Albula-spoor: '+Math.round(delta)+' m');
      distance+=delta;
      stations.push({d:distance,x:point[0],z:point[1],y:point[2],tunnel:!!segment.tunnel});
    }
  }
  if(stations.length<2)throw Error('Albula-spoor ontbreekt');
  return stations;
}

export function railPoseAt(stations, distance) {
  const d=Math.max(0,Math.min(stations.at(-1).d,distance));
  let lo=0,hi=stations.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(stations[m].d<=d)lo=m;else hi=m;}
  const a=stations[lo],b=stations[hi],t=(d-a.d)/(b.d-a.d||1);
  const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=a.y+(b.y-a.y)*t;
  const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,l=Math.hypot(dx,dz)||1;
  return {x,y,z,dx:dx/l,dy:dy/l,dz:dz/l,tunnel:a.tunnel};
}

// A shuttle simulation with continuous travel and a short stop at either end.
export function railPhase(seconds, length, speed=11) {
  const dwell=35,travel=length/speed,period=2*(travel+dwell);
  const t=((seconds%period)+period)%period;
  if(t<dwell)return {distance:0,direction:1};
  if(t<dwell+travel)return {distance:(t-dwell)*speed,direction:1};
  if(t<2*dwell+travel)return {distance:length,direction:-1};
  return {distance:length-(t-2*dwell-travel)*speed,direction:-1};
}

export function createAlbulaRailway(T, scene, segments, loadModel,{initialSeconds=5285}={}) {
  const stations=makeRailStations(segments),length=stations.at(-1).d,group=new T.Group();
  scene.add(group);
  const {materials,box,cylinder,arch,wireMaterial}=createRailwayKit(T);
  const tunnelKit=createRailwayTunnelKit(T);
  const batches=new Map(),obj=new T.Object3D(),up=new T.Vector3(0,1,0);
  const ax=new T.Vector3(),ay=new T.Vector3(),az=new T.Vector3(),matrix=new T.Matrix4();
  function poseMatrix(x,y,z,dx,dy,dz,sx,sy,sz){
    ax.set(dx,dy,dz).normalize();az.crossVectors(ax,up).normalize();ay.crossVectors(az,ax).normalize();
    matrix.makeBasis(ax,ay,az);obj.quaternion.setFromRotationMatrix(matrix);
    obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.updateMatrix();return obj.matrix.clone();
  }
  function batch(kind,geo,mat,x,z,transform){
    const key=kind+':'+Math.floor(x/500)+':'+Math.floor(z/500);
    if(!batches.has(key))batches.set(key,{kind,geo,mat,transforms:[]});
    batches.get(key).transforms.push(transform);
  }
  function part(kind,geo,mat,x,y,z,dx,dy,dz,sx,sy,sz){
    batch(kind,geo,mat,x,z,poseMatrix(x,y,z,dx,dy,dz,sx,sy,sz));
  }
  const wirePositions=new Map();
  // Sample the centreline at short intervals, including every mapped vertex.
  for(const segment of segments){
    for(let i=1;i<segment.points.length;i++){
      const a=segment.points[i-1],b=segment.points[i],dx=b[0]-a[0],dz=b[1]-a[1],dy=b[2]-a[2];
      const l=Math.hypot(dx,dz),l3=Math.hypot(dx,dy,dz);if(l<.01)continue;
      const ux=dx/l,uz=dz/l,nx=-uz,nz=ux,x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,y=(a[2]+b[2])/2;
      part('ballast',box,materials.ballast,x,y-.12,z,dx,dy,dz,l3+.05,.18,2.4);
      for(const side of [-.5,.5])
        part('rail',box,materials.rail,x+nx*side,y+.18,z+nz*side,dx,dy,dz,l3+.02,.14,.075);
      if(segment.bridge&&!segment.tunnel){
        part('bridge-deck',box,materials.stone,x,y-.38,z,dx,0,dz,l+.15,.65,2.8);
      }
    }
    if(segment.bridge&&!segment.tunnel&&segment.points.length>1){
      const local=makeRailStations([segment]),length=local.at(-1).d;
      const count=Math.max(1,Math.round(length/13)),span=length/count;
      for(let j=0;j<count;j++){
        const p=railPoseAt(local,(j+.5)*span);
        const ground=segment.points[Math.min(segment.points.length-1,Math.round(
          (j+.5)/count*(segment.points.length-1)))][3];
        const h=Math.max(0,p.y-ground+.7);
        if(h>4)part('bridge-arch',arch,materials.stone,p.x,p.y-h-.4,p.z,p.dx,0,p.dz,span+.12,h,2.8);
        else if(h>1.3)part('bridge-pier',box,materials.stone,p.x,p.y-h/2-.4,p.z,p.dx,0,p.dz,1.3,h,2.6);
      }
    }
  }
  // Follow the measured tunnel centreline in short sections through the bends.
  for(let d=0;d<length;d+=8){
    const span=Math.min(8,length-d),p=railPoseAt(stations,d+span/2);
    if(!p.tunnel)continue;
    part('tunnel-shell',tunnelKit.shell,tunnelKit.stone,p.x,p.y,p.z,p.dx,p.dy,p.dz,span+.18,1,1);
    part('tunnel-floor',box,tunnelKit.floor,p.x,p.y-.48,p.z,p.dx,p.dy,p.dz,span+.25,.32,6.12);
    part('tunnel-wire',box,materials.pole,p.x,p.y+5.25,p.z,p.dx,p.dy,p.dz,span+.15,.04,.04);
    if(Math.floor(d/8)%4===0){
      const nx=-p.dz,nz=p.dx;
      part('tunnel-light',tunnelKit.lamp,tunnelKit.light,p.x+nx*2.85,p.y+2.7,p.z+nz*2.85,
        p.dx,0,p.dz,1.4,.15,.13);
    }
  }
  for(let d=0;d<length;d+=.9){
    const p=railPoseAt(stations,d);
    part('sleeper',box,materials.sleeper,p.x,p.y+.055,p.z,p.dx,p.dy,p.dz,.20,.12,1.95);
  }
  let previous=null;
  for(let d=0;d<length;d+=35){
    const p=railPoseAt(stations,d);if(p.tunnel){previous=null;continue;}
    const nx=-p.dz,nz=p.dx,x=p.x+nx*2.15,z=p.z+nz*2.15;
    part('mast',cylinder,materials.pole,x,p.y+3.1,z,1,0,0,.11,6.2,.11);
    part('arm',box,materials.pole,p.x+nx*1.05,p.y+5.85,p.z+nz*1.05,nx,0,nz,2.35,.10,.10);
    if(previous){
      const key=Math.floor(p.x/500)+':'+Math.floor(p.z/500);
      if(!wirePositions.has(key))wirePositions.set(key,[]);
      wirePositions.get(key).push(previous.x,previous.y,previous.z,p.x,p.y+5.55,p.z);
      for(let j=0;j<6;j++){
        const point=t=>[previous.x+(p.x-previous.x)*t,
          previous.y+(p.y+5.55-previous.y)*t-.08*Math.sin(Math.PI*t),
          previous.z+(p.z-previous.z)*t];
        const a=point(j/6),b=point((j+1)/6),dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
        part('contact-wire',box,materials.pole,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,
          dx,dy,dz,Math.hypot(dx,dy,dz)+.015,.035,.035);
      }
    }
    previous={x:p.x,y:p.y+5.55,z:p.z};
  }
  const detail=[];
  for(const {kind,geo,mat,transforms} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,transforms.length);
    transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=kind==='tunnel-shell';mesh.computeBoundingSphere();group.add(mesh);
    detail.push({object:mesh,center:mesh.boundingSphere.center,radius:mesh.boundingSphere.radius,
      range:['sleeper','mast','arm','tunnel-shell','tunnel-light'].includes(kind)?850:3500});
  }
  for(const positions of wirePositions.values()){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.computeBoundingSphere();const mesh=new T.LineSegments(geo,wireMaterial);group.add(mesh);
    detail.push({object:mesh,center:geo.boundingSphere.center,radius:geo.boundingSphere.radius,range:1800});
  }
  const vehicles=new T.Group();group.add(vehicles);
  let cars=[],elapsed=0,last=null;
  Promise.all([loadModel('locomotive'),loadModel('coach')]).then(([engine,coach])=>{
    cars=[engine.clone(true),coach.clone(true),coach.clone(true),coach.clone(true)];
    for(const car of cars){car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});vehicles.add(car);}
  }).catch(error=>console.warn('Albula-trein kon niet laden',error));
  const q=new T.Matrix4(),v1=new T.Vector3(),v2=new T.Vector3(),v3=new T.Vector3(),vertical=new T.Vector3(0,1,0);
  function update(now,playing=true,cameraPosition){
    if(cameraPosition)for(const d of detail)
      d.object.visible=d.center.distanceToSquared(cameraPosition)<(d.range+d.radius)**2;
    if(last!==null&&playing)elapsed+=Math.min(.1,Math.max(0,(now-last)/1000));
    last=now;
    if(!cars.length)return;
    const trainLength=4*17.5,phase=railPhase(elapsed+initialSeconds,Math.max(1,length-trainLength),11);
    // Reverse the consist as a unit at the end of the line.
    const head=phase.distance+trainLength;
    cars.forEach((car,i)=>{
      const d=head-i*17.5,p=railPoseAt(stations,d);
      car.visible=!p.tunnel&&(!cameraPosition||cameraPosition.distanceToSquared(v1.set(p.x,p.y,p.z))<5000**2);
      v1.set(p.dx,p.dy,p.dz).normalize();
      v3.crossVectors(v1,vertical).normalize();v2.crossVectors(v3,v1).normalize();
      q.makeBasis(v1,v2,v3);car.quaternion.setFromRotationMatrix(q);
      car.position.set(p.x,p.y+.25,p.z);
    });
  }
  return {group,update,setCabMode(enabled){vehicles.visible=!enabled;},
    setTime(seconds){initialSeconds=seconds;elapsed=0;last=null;},suspend(){last=null;},stations};
}
