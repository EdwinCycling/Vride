// World-space cloud layers and persistent, wind-drifted aircraft contrails.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function cloudWind(from='north',beaufort=1){
 const angle=({north:0,east:Math.PI/2,south:Math.PI,west:Math.PI*1.5})[from]??0;
 const speed=clamp(Number(beaufort)||0,0,12)*1.6;
 return {x:-Math.sin(angle)*speed,z:Math.cos(angle)*speed};
}
export function contrailLife(age){
 return {opacity:smooth(0,4,age)*(1-smooth(85,160,age)),width:12+Math.max(0,age)*.85};
}
export function createRideCloudLayers(T,scene,sunDir,random=Math.random){
 const trails=Array.from({length:3},()=>new T.Vector4());
 const styles=Array.from({length:3},()=>new T.Vector4());
 const uniforms={uSun:{value:sunDir},uCamera:{value:new T.Vector3()},uTime:{value:0},
  uNight:{value:0},uCover:{value:0},uPaint:{value:0},uWind:{value:new T.Vector2()},
  uTrails:{value:trails},uStyles:{value:styles}};
 const material=new T.ShaderMaterial({
  uniforms,side:T.BackSide,transparent:true,depthWrite:false,depthTest:true,
  vertexShader:`
   varying vec3 vDir;
   void main(){
    vDir=position;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position.z=gl_Position.w*.999999;
   }`,
  fragmentShader:`
   varying vec3 vDir;
   uniform vec3 uSun,uCamera;
   uniform vec2 uWind;
   uniform float uTime,uNight,uCover,uPaint;
   uniform vec4 uTrails[3],uStyles[3];
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
     mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
   }
   float fbm(vec2 p){
    return .57*noise(p)+.28*noise(p*2.03+17.1)+.15*noise(p*4.11-9.2);
   }
   vec2 planePoint(vec3 d,float height){
    return uCamera.xz+d.xz*(max(200.,height-uCamera.y)/max(.025,d.y));
   }
   void main(){
    vec3 d=normalize(vDir);
    float horizon=smoothstep(.025,.16,d.y)*(1.-uPaint);
    if(horizon<.001)discard;
    vec2 low=planePoint(d,2200.)-uWind*uTime*.65;
    vec2 mid=planePoint(d,4800.)-uWind*uTime*1.25;
    vec2 high=planePoint(d,8500.)-uWind*uTime*2.1;
    // Slowly evolving fields allow clouds to form and dissipate in place.
    float evolution=sin(uTime*.012);
    vec2 cp=low*.00062;
    float puff=fbm(cp+vec2(evolution*.45,0.));
    float puffLit=fbm(cp+normalize(uSun.xz+vec2(.0001))*.13+vec2(evolution*.45,0.));
    float cum=smoothstep(.54-uCover*.24,.75-uCover*.20,puff)*(.18+.64*uCover)*smoothstep(0.,.20,uCover);
    float str=smoothstep(.62-uCover*.38,.86-uCover*.30,
     fbm(mid*.00019+vec2(6.7,sin(uTime*.006)*.35)))*uCover*.78;
    vec2 cir=vec2(high.x*.00010+high.y*.000035,high.y*.00052-high.x*.00012);
    float wis=smoothstep(.48,.79,fbm(cir+vec2(20.,sin(uTime*.008)*.27)))*(.10+.20*uCover)*smoothstep(0.,.20,uCover);
    vec3 daylight=mix(vec3(.71,.78,.87),vec3(1.17,1.08,.94),
     clamp(dot(d,uSun)*.35+.35,0.,1.));
    vec3 night=vec3(.055,.078,.125);
    vec3 base=mix(daylight,night,uNight);
    vec3 puffColor=base*mix(.75,1.18,clamp(.5+(puff-puffLit)*2.8,0.,1.));
    // Composite the high, middle and low layers in altitude order.
    float alpha=0.;vec3 col=vec3(0.);
    col=mix(col,base,wis);alpha=wis;
    col=mix(col,base*.86,str);alpha=str+alpha*(1.-str);
    col=mix(col,puffColor,cum);alpha=cum+alpha*(1.-cum);
    vec2 air=planePoint(d,9000.);
    float trail=0.;
    for(int i=0;i<3;i++){
     vec2 a=uTrails[i].xy,b=uTrails[i].zw,ab=b-a;
     float t=clamp(dot(air-a,ab)/max(dot(ab,ab),1.),0.,1.);
     float width=uStyles[i].x*(1.+(1.-t)*1.8);
     float wobble=(noise(air*.001+float(i)*7.)-.5)*width*.6;
     float dist=length(air-mix(a,b,t))+wobble;
     float line=(1.-smoothstep(width*.18,width,dist))*uStyles[i].y;
     trail=max(trail,line*(.72+.28*noise(air*.002)));
    }
    float ta=trail*(1.-uNight*.85);
    col=mix(col,base*1.15,ta);alpha=ta+alpha*(1.-ta);
    gl_FragColor=vec4(col/max(alpha,.001),clamp(alpha*horizon,0.,.94));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const layer=new T.Mesh(new T.SphereGeometry(1,32,16),material);
 layer.name='Ride cloud layers and contrails';layer.frustumCulled=false;layer.renderOrder=12;scene.add(layer);
 const events=[null,null,null],forward=new T.Vector3();
 let next=0,last=null;
 function update(time,camera,weather={},night=0,from='north',bft=1){
  if(!Number.isFinite(time))return;
  if(last===null||time<last){events.fill(null);next=time+8+random()*12;}
  last=time;
  const wind=cloudWind(from,bft);
  uniforms.uCamera.value.copy(camera.position);uniforms.uTime.value=time;
  uniforms.uWind.value.set(wind.x,wind.z);uniforms.uNight.value=clamp(night,0,1);
  uniforms.uPaint.value=clamp(weather.paint||0,0,1);
  uniforms.uCover.value=clamp((weather.cloud||0)*(.25+.75*(weather.dome||0)),0,1);
  if(time>=next&&uniforms.uPaint.value<.1){
   const slot=events.findIndex(e=>!e||time-e.start>=160);
   if(slot!==-1){
    camera.getWorldDirection(forward);
    const heading=random()*Math.PI*2,side=(random()-.5)*8000;
    const len=Math.hypot(forward.x,forward.z)||1;
    events[slot]={start:time,x:camera.position.x+forward.x/len*5500-forward.z/len*side,
     z:camera.position.z+forward.z/len*5500+forward.x/len*side,
     dx:Math.cos(heading)*180,dz:Math.sin(heading)*180};
   }
   next=time+35+random()*45;
  }
  events.forEach((e,i)=>{
   if(!e){styles[i].set(1,0,0,0);return;}
   const age=time-e.start;
   if(age>=160){events[i]=null;styles[i].set(1,0,0,0);return;}
   const life=contrailLife(age),wx=wind.x*age*2.1,wz=wind.z*age*2.1;
   trails[i].set(e.x+wx,e.z+wz,e.x+e.dx*age+wx,e.z+e.dz*age+wz);
   styles[i].set(life.width,life.opacity*.65,0,0);
  });
 }
 return {update,layer};
}
