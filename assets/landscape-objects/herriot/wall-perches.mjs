// The wall owner supplies the mounted mesh and its original placement site.
// No guessed wall height, regenerated wall or scene mutation is used here.
export function createHerriotWallPerches(T,placements=[]){
  if(!T?.Raycaster||!T?.Vector3||!T?.Matrix3)throw TypeError('Three geometry required');
  const ray=new T.Raycaster(),normal=new T.Vector3(),matrix=new T.Matrix3(),origin=new T.Vector3(),down=new T.Vector3(0,-1,0);
  const sites=[],parts=new Map(),byPoint=new Map();
  for(const entry of placements){
    const {item,object,sourceSite}=entry??{};
    if(item?.kind!=='herriot-wall'||sourceSite?.type!=='wall'||item.segment!==sourceSite.segment||
       item.objectId!==JSON.stringify([sourceSite.segment,sourceSite.anchor])||
       !Array.isArray(item.points)||item.points.length<3||!object?.isObject3D||
       !Number.isFinite(sourceSite.station)||!(sourceSite.length>0))continue;
    object.updateWorldMatrix(true,true);
    const pts=item.points,wallParts=[];
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
      if(!Number.isFinite(len)||len<.05)continue;
      wallParts.push({x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,yaw:Math.atan2(-dz,dx),width:len+.02,depth:.72});
    }
    parts.set(item.objectId,wallParts);
    const minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1]));
    function top(x,z){
      ray.set(origin.set(x,maxY+item.height+3,z),down);ray.near=0;ray.far=maxY-minY+item.height+6;
      const hits=ray.intersectObject(object,true);
      for(const hit of hits){
        if(!hit.face)continue;
        matrix.getNormalMatrix(hit.object.matrixWorld);normal.copy(hit.face.normal).applyMatrix3(matrix).normalize();
        if(normal.y>=.75)return hit.point.y;
      }
      return null;
    }
    for(const fraction of [.25,.5,.75]){
      const n=(pts.length-1)*fraction,i=Math.min(pts.length-2,Math.floor(n)),t=n-i;
      const a=pts[i],b=pts[i+1],x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t,y=top(x,z);
      if(!Number.isFinite(y))continue;
      // Check the actual upper surface under the bird's feet.
      const foot=[[-.05,0],[.05,0],[0,-.05],[0,.05]].map(([u,v])=>top(x+u,z+v));
      if(!foot.every(h=>Number.isFinite(h)&&Math.abs(h-y)<=.09))continue;
      const id=item.objectId+':perch:'+fraction;
      const site={id,kind:'wall',approved:true,edge:item.segment,x,z,perchY:y,supportId:item.objectId,
        canonicalStation:sourceSite.station+(fraction-.5)*sourceSite.length};
      sites.push(site);byPoint.set(id,site);
    }
  }
  return {
    sites:edge=>sites.filter(s=>s.edge===edge),
    at:(x,z,edge)=>sites.find(s=>s.edge===edge&&Math.hypot(s.x-x,s.z-z)<.02)??null,
    owns:(box,id)=>box?.kind==='herriot-wall'&&(parts.get(id)??[]).some(p=>
      Math.abs(p.x-box.x)<.01&&Math.abs(p.z-box.z)<.01&&Math.abs(p.width-box.width)<.01&&
      Math.abs(p.depth-box.depth)<.01&&Math.abs(Math.sin(p.yaw-box.yaw))<.001)
  };
}
