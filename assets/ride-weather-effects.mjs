// Local precipitation and distant lightning use scene geometry in world space.
export function createRideWeatherEffects(T,scene,pixelScale,worldOffset={value:new T.Vector3()}){
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3(),bounds=new T.Box3(),lastPosition=new T.Vector3(Infinity,0,0);
 let lastCovered=false;
 const roofs=[];
 // Collect only actual overhead surfaces. Ground, trees and opaque walls do not
 // count as shelter. Explicit tags also cover merged tunnel roof geometry.
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{
  if(!o.isMesh||(!o.userData.weatherShelter&&!/\b(awning|canopy|roof|tunnel ceiling|bridge deck)\b/i.test(o.name)))return;
  if(o.isInstancedMesh){o.computeBoundingBox();bounds.copy(o.boundingBox).applyMatrix4(o.matrixWorld);}
  else {o.geometry.computeBoundingBox();bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);}
  if(!bounds.isEmpty())roofs.push({object:o,box:bounds.clone()});
 });
 ray.far=25;
 function isSheltered(position){
  if(!position)return false;
  if(lastPosition.distanceToSquared(position)<.16)return lastCovered;
  lastPosition.copy(position);origin.copy(position);origin.y+=26.3;ray.set(origin,down);lastCovered=false;
  for(const {object,box} of roofs){
   if(origin.x<box.min.x||origin.x>box.max.x||origin.z<box.min.z||origin.z>box.max.z||box.max.y<origin.y-ray.far||box.min.y>origin.y)continue;
   if(ray.intersectObject(object,false).length){lastCovered=true;break;}
  }
  return lastCovered;
 }
 const n=7500,positions=new Float32Array(n*3);
 let seed=87352;
 for(let i=0;i<positions.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;positions[i]=seed/4294967296*34;}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(positions,3));
 const hailU={uTime:{value:0},uAmount:{value:0},uPx:pixelScale??{value:900},uWeatherOrigin:worldOffset};
 const hail=new T.Points(geo,new T.ShaderMaterial({
  uniforms:hailU,transparent:true,depthWrite:false,
  vertexShader:`uniform float uTime,uPx; uniform vec3 uWeatherOrigin; varying float vA;
   void main(){
    float fall=uTime*12.;vec3 p=position+vec3(uTime*1.1,-fall,uTime*.5);
    p=mod(p-(cameraPosition+uWeatherOrigin),34.)-17.+cameraPosition;
    float bounce=fract((position.y-fall)/34.);p.y+=.32*abs(sin(bounce*38.))*pow(1.-bounce,8.);
    vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
    float d=-mv.z;gl_PointSize=clamp(.035*uPx/max(d,.1),1.2,8.);
    vA=(1.-smoothstep(12.,17.,d))*smoothstep(.5,1.5,d);
   }`,
  fragmentShader:`uniform float uAmount; varying float vA;
   void main(){vec2 p=gl_PointCoord-.5;float r=length(p);
    gl_FragColor=vec4(vec3(.86,.93,1.)*(.8+.2*(1.-r)),(1.-smoothstep(.34,.5,r))*vA*uAmount);}`
 }));
 hail.name='Hail';hail.frustumCulled=false;hail.renderOrder=3;hail.visible=false;scene.add(hail);
 const flashLight=new T.DirectionalLight(0xc5d5ff,0);flashLight.name='Lightning illumination';
 flashLight.position.set(12,40,-18);scene.add(flashLight,flashLight.target);
 const boltPoints=[],boltPath=[[0,0,0],[1,-4,0],[-1,-7,0],[2,-10,0],[0,-14,0],[-1,-19,0],[0,-23,0]];
 for(let i=1;i<boltPath.length;i++)boltPoints.push(...boltPath[i-1],...boltPath[i]);
 for(const [a,b] of [[2,[-5,-12,0]],[4,[5,-18,0]]])boltPoints.push(...boltPath[a],...b);
 const bolt=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(boltPoints,3)),
  new T.LineBasicMaterial({color:0xc9d9ff,transparent:true,opacity:0,depthWrite:false,toneMapped:false}));
 bolt.name='Distant lightning';bolt.visible=false;scene.add(bolt);
 let next=5,lastStorm=false,elapsed=0,flashAt=-100,angle=.7,sequence=0;
 const pulse=(t,c,w)=>Math.exp(-Math.pow((t-c)/w,2));
 function update(dt,time,{hail:amount=0,storm=0}={},covered=false,position,forward){
  hailU.uTime.value=time;hailU.uAmount.value=covered?0:amount;hail.visible=hailU.uAmount.value>.01;
  elapsed+=Math.max(0,Math.min(dt,.25));
  if(storm>.1&&!lastStorm){next=elapsed+5;flashAt=-100;}
  lastStorm=storm>.1;
  if(lastStorm&&elapsed>=next){
   flashAt=elapsed;sequence++;angle=sequence*2.39996;next=elapsed+14+(sequence*7%17);
  }
  const age=elapsed-flashAt;
  // Soft, separated pulses avoid rapid strobing.
  const flash=lastStorm?storm*Math.max(pulse(age,.18,.13),.55*pulse(age,.85,.20)):0;
  flashLight.intensity=flash*3.5;
  bolt.visible=flash>.07&&!!position;
  bolt.material.opacity=Math.min(.9,flash);
  if(bolt.visible){
   const fx=forward?.x??0,fz=forward?.z??1,side=Math.sin(angle)*42;
   bolt.position.set(position.x+fx*125-fz*side,position.y+76,position.z+fz*125+fx*side);
   bolt.rotation.y=angle;
  }
  return flash;
 }
 return {isSheltered,update,presentationObjects:[hail,flashLight,flashLight.target,bolt]};
}
