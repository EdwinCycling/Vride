import { normalizeRideTime, routeSkyLocation, rideSkyClock, formatRideClock, approximateSky, skyBlend, skyVector, solarPhase } from './ride-time.js?v=5';
import { createRideMeteors } from './ride-shooting-stars.js?v=2';
import { createRideHeadlamp,readRideHeadlamp } from './ride-headlamp.mjs?v=1';
// Shared rider rig uses +Z forward. Keep both lenses next to the bike hardware.
export const opponentBikeLights=Object.freeze({
 radius:.026,
 front:Object.freeze({y:.922,z:.518,color:0xfff0ce}),
 rear:Object.freeze({y:.937,z:-.426,color:0xff5055})
});
// Both rider and nearby opponent lamps use the same physical light and aim.
function aimRideHeadlamp(lamp,pose,roadAhead){
 lamp.position.set(pose.x+pose.tx*.80,pose.y+.97,pose.z+pose.tz*.80);
 lamp.target.position.set(roadAhead?.x??pose.x+pose.tx*22,(roadAhead?.y??pose.y)-.10,roadAhead?.z??pose.z+pose.tz*22);
}
export function formatDeviceRideClock(now=Date.now()) {
 const date=new Date(now);
 return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}
export function createRideTimeScene(T,{scene,camera,sky,dome,sun,sunDir,hemi,renderer,readout}){
 const originalDir=sunDir.clone(),originalSky=hemi.color.clone(),originalGround=hemi.groundColor.clone();
 const originalBackground=scene.background,originalSkyVisible=sky.visible,deepNightBackground=new T.Color(0x02050a);
 const moon=new T.Mesh(new T.PlaneGeometry(10.2,10.2),new T.ShaderMaterial({
  uniforms:{phase:{value:.65},signSide:{value:1},opacity:{value:1}},
  transparent:true,depthWrite:false,vertexShader:'varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float phase,signSide,opacity; varying vec2 p;
  void main(){float r=dot(p,p);if(r>1.) discard;
   float z=sqrt(max(0.,1.-r)); float k=phase*2.-1.;
   float sunlight=smoothstep(-.032,.053,k*z+signSide*sqrt(max(0.,1.-k*k))*p.x);
   float craters=.82+.08*sin(p.x*19.+p.y*11.)+.08*sin(p.y*23.-p.x*9.);
   gl_FragColor=vec4(vec3(.92,.93,1.)*craters*(.015+.98*sunlight),(1.-smoothstep(.93,1.,r))*opacity);
  }`
 }));
 moon.name='Ride time moon';moon.visible=false;moon.renderOrder=10;scene.add(moon);
 const lamp=createRideHeadlamp(T,scene);
 // The ride supports five configured pacers. Reuse a bounded pool of lights
 // for those riders and nearby race/online riders, without per-rider shaders.
 const opponentLamps=[],lightOwners=new Map(),maxOpponentLamps=5;
 const riderPosition=new T.Vector3(),candidatePosition=new T.Vector3(),direction=new T.Vector3();
 const opponentPose={x:0,y:0,z:0,tx:0,tz:1};
 const duskTint=new T.Color(0xffad74), moonDirection=new T.Vector3(), dayFog=new T.Color(),nightFog=new T.Color(0x263953),skyTint=new T.Color(0x627fa0),groundTint=new T.Color(0x303743);
 const duskHorizon=new T.Vector3(.58,.30,.15);
 const vh=new T.Vector3(.025,.047,.085),vz=new T.Vector3(.008,.015,.037);
 const starGeometry=new T.BufferGeometry(),starPositions=[],starSizes=[],starBrightness=[];
 // A fixed celestial sphere keeps stars steady while the rider moves.
 let seed=38127;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<2200;i++){
  const y=.035+.965*random(),a=random()*Math.PI*2,r=Math.sqrt(1-y*y);
  starPositions.push(700*r*Math.cos(a),700*y,700*r*Math.sin(a));
  const magnitude=random();
  starSizes.push(.75+Math.pow(magnitude,3)*2.1+(magnitude>.995?1.8:0));
  starBrightness.push(.32+.68*magnitude);
 }
 starGeometry.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));
 starGeometry.setAttribute('aSize',new T.Float32BufferAttribute(starSizes,1));
 starGeometry.setAttribute('aBrightness',new T.Float32BufferAttribute(starBrightness,1));
 const stars=new T.Points(starGeometry,new T.ShaderMaterial({
  uniforms:{opacity:{value:0}},transparent:true,depthWrite:false,toneMapped:false,
  vertexShader:'attribute float aSize,aBrightness; varying float brightness; void main(){brightness=aBrightness;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize;}',
  fragmentShader:'uniform float opacity; varying float brightness; void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.86,.91,1.,opacity*brightness*(1.-smoothstep(.18,.5,d)));}'
 }));
 stars.name='Ride time stars';stars.frustumCulled=false;stars.renderOrder=9;stars.visible=false;scene.add(stars);
 const meteors=createRideMeteors(T,scene);
 const easedSun=originalDir.clone(),targetSun=new T.Vector3();
 let oldMode='standard', cacheAt=-Infinity, cached, cachedId, cachedMode, lastLabel='',lastFrame=null,blend={night:0,lamp:0,day:1,twilight:0};
 function reset(){
  meteors.reset();
  moon.visible=false;lamp.intensity=0;for(const light of opponentLamps)light.intensity=0;lightOwners.clear();sunDir.copy(originalDir);
  sky.visible=originalSkyVisible;scene.background=originalBackground;
  sky.material.uniforms.sunPosition.value.copy(originalDir);
  hemi.color.copy(originalSky);hemi.groundColor.copy(originalGround);
  blend={night:0,lamp:0,day:1,twilight:0};easedSun.copy(originalDir);
 }
 function step({mode,elapsed,route,pose,roadAhead,weather,skyUniforms,renderAt,now=Date.now(),force=false}){
  riderPosition.set(pose.x,pose.y,pose.z);
  mode=normalizeRideTime(mode);
  const dt=lastFrame===null?1:Math.max(0,Math.min(.25,(renderAt-lastFrame)/1000));lastFrame=renderAt;
  const mix=1-Math.exp(-dt/2.5);
  const labelEl=readout.querySelector('[data-i18n]');
  if(labelEl?.dataset){const key=['virtual','dark','noon'].includes(mode)?'Local vRide time':'Local time';if(labelEl.dataset.i18n!==key){labelEl.dataset.i18n=key;labelEl.textContent=globalThis.ICSA_I18N?.t(key)||key;}}
  const fogLamp=Math.max(0,Math.min(1,((weather.fog??0)-.003)/.012));
  function positionLamp(level,dark=false){
   lamp.intensity=level>.02?(dark?540:390)*level:0;
   if(lamp.intensity>0)aimRideHeadlamp(lamp,pose,roadAhead);
   else for(const light of opponentLamps)light.intensity=0;
  }
  stars.position.copy(camera.position);
  if(mode==='standard'&&oldMode==='standard'){
   const solarNight=skyBlend(approximateSky(rideSkyClock('real',elapsed,now,routeSkyLocation(route)),routeSkyLocation(route)).sun.altitude).night;
   stars.material.uniforms.opacity.value=(weather.stars||0)*solarNight*(1-weather.dome*.6);
   stars.visible=stars.material.uniforms.opacity.value>.01;
   meteors.update(renderAt,stars.material.uniforms.opacity.value,camera);
   moon.visible=stars.material.uniforms.opacity.value>.05;
   if(moon.visible){
    // The starry weather preset keeps a visible moon in the forward sky.
    moonDirection.set(.28,.40,-1).normalize().applyQuaternion(camera.quaternion);
    moon.position.copy(camera.position).addScaledVector(moonDirection,660);
    moon.quaternion.copy(camera.quaternion);moon.material.uniforms.phase.value=.42;
    moon.material.uniforms.signSide.value=1;moon.material.uniforms.opacity.value=weather.stars;
   }
   blend.lamp=fogLamp;positionLamp(fogLamp);
   const label=formatDeviceRideClock(now);
   if(lastLabel!==label){readout.querySelector('time').textContent=label;lastLabel=label;}
   readout.hidden=false;readout.dataset.mode=mode;readout.dataset.phase='day';
   return blend;
  }
  const loc=routeSkyLocation(route), id=loc.timezone+loc.lon;
  if(force||mode!==cachedMode||id!==cachedId||renderAt-cacheAt>=400){
   const clock=rideSkyClock(mode==='standard'?'real':mode,elapsed,now,loc), bodies=approximateSky(clock,loc);
   cached={clock,...bodies};cacheAt=renderAt;cachedMode=mode;cachedId=id;
  }
  const b=cached;
  const target=mode==='standard'?{night:0,lamp:0,day:1,twilight:0}:skyBlend(b.sun.altitude);
  for(const key of Object.keys(target))blend[key]+=(target[key]-blend[key])*mix;
  if(mode==='standard'&&blend.night<.001&&blend.day>.999){reset();oldMode=mode;return step({mode,elapsed,route,pose,roadAhead,weather,skyUniforms,renderAt,now});}
  if(mode!=='standard')oldMode=mode;
  const dark=mode==='dark';
  // At deep night the daylight Sky shader is not a valid fallback under the
  // weather dome. Disable it explicitly; a missing dome fragment stays dark.
  const deepNight=blend.night>=.995;sky.visible=originalSkyVisible&&!deepNight;scene.background=deepNight?deepNightBackground:originalBackground;
  readout.hidden=false;const label=dark?'00:00':['virtual','noon'].includes(mode)?formatRideClock(b.clock):formatDeviceRideClock(now);
  if(lastLabel!==label){readout.querySelector('time').textContent=label;lastLabel=label;}
  readout.dataset.mode=mode;readout.dataset.phase=solarPhase(b.sun);
  readout.title=({night:'Nacht',dawn:'Ochtendgloren',dusk:'Avondschemering',day:'Dag'})[readout.dataset.phase];
  targetSun.fromArray(mode==='standard'?originalDir.toArray():skyVector(Math.max(-6,b.sun.altitude),b.sun.azimuth));
  easedSun.lerp(targetSun,mix).normalize();sunDir.copy(easedSun);
  sky.material.uniforms.sunPosition.value.copy(sunDir);
  sun.intensity=weather.sun*blend.day;sun.color.lerp(duskTint,blend.twilight*.55);
  hemi.intensity=weather.hemi*((dark?.10:.20)+(dark?.90:.80)*blend.day);
  hemi.color.copy(originalSky).lerp(skyTint,blend.night*.76);hemi.groundColor.copy(originalGround).lerp(groundTint,blend.night*.80);
  scene.fog.color.copy(dayFog.fromArray(weather.fogCol)).lerp(nightFog,blend.night*.93);
  const warmth=blend.twilight*(1-weather.dome)*.58;
  skyUniforms.uH.value.lerp(duskHorizon,warmth).lerp(vh,blend.night);
  skyUniforms.uZ.value.lerp(vz,blend.night);
  skyUniforms.uA.value=Math.max(skyUniforms.uA.value,blend.night*.997,warmth*.55);
  skyUniforms.uPaint.value=0;
  renderer.toneMappingExposure=weather.expo*(1-(dark?.57:.45)*blend.night);
  stars.material.uniforms.opacity.value=blend.night*(1-weather.dome*.72);
  stars.visible=stars.material.uniforms.opacity.value>.01;
  meteors.update(renderAt,Math.max(stars.material.uniforms.opacity.value,(weather.stars||0)*.7),camera);
  moon.visible=b.moon.altitude>2&&blend.night>.03&&weather.dome<.76;
  if(moon.visible){
   moon.position.copy(camera.position).addScaledVector(moonDirection.fromArray(skyVector(b.moon.altitude,b.moon.azimuth)),660);
   moon.quaternion.copy(camera.quaternion);
   moon.material.uniforms.phase.value=b.moon.phase;moon.material.uniforms.signSide.value=b.moon.waxing?1:-1;moon.material.uniforms.opacity.value=(1-blend.day)*(1-weather.dome*.85);
  }
  blend.lamp=Math.max(blend.lamp,fogLamp);positionLamp(blend.lamp,dark);
  return blend;
 }
 const markersGeo=new T.SphereGeometry(opponentBikeLights.radius,8,6);
 const markersFront=new T.MeshBasicMaterial({color:opponentBikeLights.front.color,toneMapped:false});
 const markersRear=new T.MeshBasicMaterial({color:opponentBikeLights.rear.color,toneMapped:false});
 function bike(root){
  const pair=new T.Group();pair.visible=false;pair.name='Ride time opponent lights';
  const front=new T.Mesh(markersGeo,markersFront),rear=new T.Mesh(markersGeo,markersRear);
  front.name='Opponent cockpit headlight';front.position.set(0,opponentBikeLights.front.y,opponentBikeLights.front.z);front.scale.set(1.14,.65,1.08);
  rear.name='Opponent under-saddle taillight';rear.position.set(0,opponentBikeLights.rear.y,opponentBikeLights.rear.z);rear.scale.set(1.15,.85,.66);
  pair.add(front,rear);root.add(pair);return pair;
 }
 function updateOpponentHeadlamp(models,roadAheadFor){
  if(!(lamp.intensity>0)){for(const light of opponentLamps)light.intensity=0;lightOwners.clear();return;}
  const candidates=[];
  for(const model of models){
   const root=model?.root;if(!root?.visible)continue;
   root.getWorldPosition(candidatePosition);
   const distance=candidatePosition.distanceToSquared(riderPosition);
   if(Number.isFinite(distance))candidates.push({model,root,distance,configured:!!model.pacerBeacon});
  }
  // Prefer configured pacers. Existing owners get a small distance margin
  // at the budget boundary so nearly tied riders do not exchange lights.
  candidates.sort((a,b)=>Number(b.configured)-Number(a.configured)||
    (a.distance-(lightOwners.has(a.root)?9:0))-(b.distance-(lightOwners.has(b.root)?9:0)));
  const chosen=candidates.slice(0,maxOpponentLamps),roots=new Set(chosen.map(c=>c.root));
  for(const [root,light] of lightOwners)if(!roots.has(root)){light.intensity=0;lightOwners.delete(root);}
  for(const {model,root} of chosen){
   let light=lightOwners.get(root);
   if(!light){
    const used=new Set(lightOwners.values());light=opponentLamps.find(l=>!used.has(l));
    if(!light){light=createRideHeadlamp(T,scene);light.name='Opponent bicycle headlamp';opponentLamps.push(light);}
    lightOwners.set(root,light);
   }
   root.getWorldPosition(candidatePosition);root.getWorldDirection(direction);
   const horizontal=Math.hypot(direction.x,direction.z)||1;
   opponentPose.x=candidatePosition.x;opponentPose.y=candidatePosition.y;opponentPose.z=candidatePosition.z;
   opponentPose.tx=direction.x/horizontal;opponentPose.tz=direction.z/horizontal;
   light.intensity=lamp.intensity;light.color.copy(lamp.color);
   aimRideHeadlamp(light,opponentPose,roadAheadFor?.(model));
  }
 }
 return {step,bike,updateOpponentHeadlamp,presentationObjects:[moon,stars,meteors.mesh],headlampState:()=>readRideHeadlamp(lamp)};
}
export function mountWeatherStation(T,scene,road,ground,near){
 const p=road.filter(v=>v.segmentId==='stelvio-ai-climb').at(-1);
 if(!p)return null;
 let site;
 for(const d of [16,20,25,30,36,45])for(const side of [-1,1]){
  const x=p.x-p.tz*d*side,z=p.z+p.tx*d*side;
  const ys=[[0,0],[3,0],[-3,0],[0,2],[0,-2]].map(([dx,dz])=>ground(x+dx,z+dz));
  if(!site&&ys.every(Number.isFinite)&&Math.max(...ys)-Math.min(...ys)<2.9&&Math.abs(ys[0]-p.y)<9&&(near(x,z,24)?.d??24)>=10)
   site={x,z,y:ys[0],yaw:Math.atan2(p.x-x,p.z-z)};
 }
 if(!site)return null;
 const group=new T.Group(), timber=new T.MeshStandardMaterial({color:0x78675d,roughness:.89}),stone=new T.MeshStandardMaterial({color:0x7d7a72}),roof=new T.MeshStandardMaterial({color:0x4f5355});
 const glass=new T.MeshStandardMaterial({color:0x495b65,emissive:0xffa53e,emissiveIntensity:0,roughness:.32});
 const box=(n,m,x,y,z,w,h,d)=>{const a=new T.Mesh(new T.BoxGeometry(w,h,d),m);a.name=n;a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;group.add(a);return a;};
 box('Stone foundation',stone,0,-.45,0,4.35,1.35,3.55);
 box('Weather station building',timber,0,1.3,0,4.15,2.60,3.35);
 for(const side of [-1,1]){
  const a=box('Sheltered slate roof',roof,side*1.10,2.89,0,2.40,.16,3.80);a.rotation.z=-side*.33;
 }
 box('Door',roof,-1.03,1.00,1.69,.75,2,.08);
 box('Lit observation window',glass,.84,1.40,1.70,1.34,.76,.10);
 box('Mast',roof,-2.62,2.64,-.78,.18,5.32,.18);box('Instrument cross arm',roof,-2.62,5.24,-.78,1.32,.12,.17);
 box('Instrument beacon',glass,-2.62,5.38,-.78,.27,.15,.25);
 group.name='Stelvio weather station';group.position.set(site.x,site.y,site.z);group.rotation.y=site.yaw;scene.add(group);
 return {update(night){glass.emissiveIntensity=night*1.55;},site};
}
