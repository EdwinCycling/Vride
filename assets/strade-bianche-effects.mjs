import {STRADE_2021} from './strade-bianche-2021.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Rain suppresses dry dust immediately. Residual moisture is supplied by the
// weather owner, so the road does not dry instantly when the rain stops.
export function stradeDustRate({routeId,surface,rain,wetness,speedMps}={}){
  if(routeId!==STRADE_2021.id||surface!=='limestone-gravel'||
    ![rain,wetness,speedMps].every(Number.isFinite)||rain>0||wetness>=.8||speedMps<1)return 0;
  return Math.round(clamp(speedMps,0,20)*3.2*(1-clamp(wetness/.8,0,1))**2);
}

export function createStradeDust(T,scene,{capacity=180,seed=17}={}){
  if(!Number.isInteger(capacity)||capacity<8||capacity>500)throw RangeError('Ongeldige stofcapaciteit');
  const positions=new Float32Array(capacity*3),sizes=new Float32Array(capacity),alpha=new Float32Array(capacity);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('aSize',new T.BufferAttribute(sizes,1));geometry.setAttribute('aAlpha',new T.BufferAttribute(alpha,1));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
    tint:{value:new T.Color(0xdac6a0)},viewportHeight:{value:720}},
    vertexShader:`attribute float aSize; attribute float aAlpha; uniform float viewportHeight;
      varying float opacity; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0);
      gl_Position=projectionMatrix*mv; gl_PointSize=clamp(aSize*projectionMatrix[1][1]*viewportHeight/max(1.0,-mv.z),1.0,80.0);opacity=aAlpha; }`,
    fragmentShader:`uniform vec3 tint; varying float opacity; void main(){vec2 p=gl_PointCoord*2.0-1.0;
      float r=dot(p,p);float a=pow(max(0.0,1.0-r),2.5)*opacity;
      if(a<0.003)discard; gl_FragColor=vec4(tint,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
  const cloud=new T.Points(geometry,material);cloud.frustumCulled=false;cloud.name='Strade dry gravel dust';scene.add(cloud);
  const particles=Array.from({length:capacity},()=>null);let cursor=0,remainder=0,state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  function clear(){particles.fill(null);alpha.fill(0);sizes.fill(0);remainder=0;geometry.setDrawRange(0,0);}
  function update(dt,context={}){
    if(!Number.isFinite(dt)||dt<0)return;
    dt=Math.min(.1,dt);
    if(context.routeId!==STRADE_2021.id||!Number.isFinite(context.rain)||!Number.isFinite(context.wetness)||
      context.rain>0||context.wetness>=.8){clear();return;}
    const {rear,forward}=context,wind=context.wind??{x:0,z:0};
    const valid=rear&&forward&&[rear.x,rear.y,rear.z,forward.x,forward.z,wind.x,wind.z].every(Number.isFinite);
    const rate=valid?stradeDustRate(context):0;
    remainder+=rate*dt;
    while(remainder>=1){
      remainder--;const lateral=(random()-.5)*.24,back=.08+random()*.35;
      particles[cursor]={x:rear.x-forward.x*back-forward.z*lateral,y:rear.y+.04+random()*.08,
        z:rear.z-forward.z*back+forward.x*lateral,vx:-forward.x*(.4+random()*1.1)+(random()-.5)*.7,
        vy:.22+random()*.55,vz:-forward.z*(.4+random()*1.1)+(random()-.5)*.7,
        age:0,life:.65+random()*.8,size:.10+random()*.15};
      cursor=(cursor+1)%capacity;
    }
    for(let i=0;i<capacity;i++){
      const p=particles[i];if(!p)continue;p.age+=dt;
      if(p.age>=p.life){particles[i]=null;alpha[i]=0;continue;}
      p.x+=(p.vx+wind.x*.16)*dt;p.y+=p.vy*dt;p.z+=(p.vz+wind.z*.16)*dt;
      const f=p.age/p.life;positions.set([p.x,p.y,p.z],i*3);
      sizes[i]=p.size*(1+3*f);alpha[i]=.21*Math.sin(Math.PI*clamp(f,0,1))*(1-f);
    }
    geometry.setDrawRange(0,capacity);
    for(const a of Object.values(geometry.attributes))a.needsUpdate=true;
    if(Number.isFinite(context.viewportHeight)&&context.viewportHeight>0)material.uniforms.viewportHeight.value=context.viewportHeight;
  }
  clear();return {update,clear,dispose(){clear();cloud.removeFromParent();geometry.dispose();material.dispose();}};
}

// Candidate path for an unaccompanied farm dog. Callers must supply the actual
// rendered surface and physical obstacle owner. A missing measurement rejects it.
export function planStradeDogCrossing({routeId,station,side,frame,ground,roadSurface,clearAt,water}={}){
  if(routeId!==STRADE_2021.id||![station,side,frame?.x,frame?.z,frame?.tx,frame?.tz,frame?.halfWidth].every(Number.isFinite)||
    ![1,-1].includes(side)||frame.halfWidth<1||[ground,roadSurface,clearAt,water].some(f=>typeof f!=='function'))return null;
  const norm=Math.hypot(frame.tx,frame.tz);if(norm<.99||norm>1.01)return null;
  const extent=frame.halfWidth+3.5,poses=[];
  for(let i=0;i<=40;i++){
    const lateral=side*extent*(1-2*i/40),x=frame.x-frame.tz*lateral,z=frame.z+frame.tx*lateral;
    const onRoad=Math.abs(lateral)<=frame.halfWidth;
    const y=onRoad?roadSurface(station,lateral,x,z):ground(x,z);
    if(!Number.isFinite(y)||water(x,z)!==false||clearAt(x,z,y,.85,onRoad)!==true)return null;
    poses.push({x,y,z,yaw:Math.atan2(frame.tz*side,-frame.tx*side)});
  }
  for(let i=1;i<poses.length;i++)if(Math.abs(poses[i].y-poses[i-1].y)> .24)return null;
  return {routeId,station,side,poses,length:2*extent};
}
export function sampleStradeDogCrossing(plan,phase){
  if(!plan?.poses?.length||!Number.isFinite(phase))return null;
  const t=clamp(phase,0,1)*(plan.poses.length-1),i=Math.min(plan.poses.length-2,Math.floor(t)),f=t-i;
  const a=plan.poses[i],b=plan.poses[i+1];
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,yaw:a.yaw};
}
export function canStartStradeDogCrossing({station,position,speedMps,paused,movingForward,duration=6}={}){
  return [station,position,speedMps,duration].every(Number.isFinite)&&duration>0&&!paused&&movingForward===true&&
    speedMps>=1&&speedMps<=12&&station-position>=Math.max(45,speedMps*duration+30)&&station-position<=120;
}
