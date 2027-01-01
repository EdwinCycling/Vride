// Angular motion on the celestial sphere keeps meteors independent of road motion.
export function createMeteorSchedule(random=Math.random) {
 let next=null, active=null, last=null;
 const range=(a,b)=>a+(b-a)*random();
 function update(now,visibility) {
  if(!Number.isFinite(now))return null;
  if(visibility<.35 || (last!==null && (now<last || now-last>5000))){
   next=null;active=null;last=now;
   return null;
  }
  last=now;
  if(next===null)next=now+range(4000,10000);
  if(active && now>=active.start+active.duration)active=null;
  if(!active && now>=next){
   active={start:now,duration:range(850,1450),azimuth:range(0,Math.PI*2),
    altitude:range(.48,1.12),side:random()<.5?-1:1,slant:range(.35,.8),
    travel:range(.30,.46),tail:range(.09,.17),width:range(.0035,.0065)};
   next=now+range(18000,45000);
  }
  if(!active)return null;
  const progress=Math.max(0,Math.min(1,(now-active.start)/active.duration));
  const fade=Math.min(1,progress/.13,(1-progress)/.32);
  return {...active,progress,opacity:Math.max(0,fade)*Math.min(1,visibility)};
 }
 return {update,reset(){next=null;active=null;last=null;}};
}

export function createRideMeteors(T,scene,random=Math.random) {
 const schedule=createMeteorSchedule(random);
 const material=new T.ShaderMaterial({
  uniforms:{direction:{value:new T.Vector3()},tangent:{value:new T.Vector3()},
   across:{value:new T.Vector3()},tail:{value:0},width:{value:0},opacity:{value:0}},
  transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  vertexShader:`
   uniform vec3 direction,tangent,across;
   uniform float tail,width;
   varying vec2 vUv;
   void main(){
    vUv=uv;
    vec3 p=600.*normalize(direction+tangent*(uv.x-1.)*tail+across*(uv.y-.5)*width);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   uniform float opacity;
   varying vec2 vUv;
   void main(){
    float y=abs(vUv.y-.5)*2.;
    float x=vUv.x;
    float hx=(x-.94)*28., hy=y*2.7;
    float head=exp(-hx*hx-hy*hy);
    float trail=(1.-smoothstep(.0,.24+ .55*x,y))*pow(x,2.)*(1.-smoothstep(.94,1.,x));
    float glow=(1.-smoothstep(.0,1.,y))*pow(x,4.);
    float edge=1.-smoothstep(.97,1.,x);
    gl_FragColor=vec4(mix(vec3(.48,.69,1.),vec3(1.,.94,.76),x),opacity*(head*2.2+trail*1.3+glow*.55)*edge);
   }`
 });
 const meteor=new T.Mesh(new T.PlaneGeometry(1,1),material);
 meteor.name='Ride time shooting star';meteor.frustumCulled=false;meteor.renderOrder=11;
 meteor.visible=false;scene.add(meteor);
 const d=new T.Vector3(),h=new T.Vector3(),down=new T.Vector3(),t=new T.Vector3(),u=new T.Vector3();
 return {
  mesh:meteor,
  update(now,visibility,camera){
   const state=schedule.update(now,visibility);
   meteor.visible=!!state&&state.opacity>.001;
   if(!meteor.visible)return;
   const {azimuth:a,altitude:e,side,slant,progress,travel}=state;
   d.set(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e));
   h.set(Math.cos(a)*side,0,-Math.sin(a)*side);
   down.set(Math.sin(a)*Math.sin(e),-Math.cos(e),Math.cos(a)*Math.sin(e));
   t.copy(down).multiplyScalar(Math.cos(slant)).addScaledVector(h,Math.sin(slant)).normalize();
   const angle=progress*travel;
   const uniforms=material.uniforms;
   uniforms.direction.value.copy(d).multiplyScalar(Math.cos(angle)).addScaledVector(t,Math.sin(angle));
   uniforms.tangent.value.copy(t).multiplyScalar(Math.cos(angle)).addScaledVector(d,-Math.sin(angle));
   u.crossVectors(uniforms.direction.value,uniforms.tangent.value).normalize();
   uniforms.across.value.copy(u);uniforms.tail.value=state.tail;
   uniforms.width.value=state.width*5;uniforms.opacity.value=state.opacity;
   meteor.position.copy(camera.position);
  },
  reset(){schedule.reset();meteor.visible=false;}
 };
}
