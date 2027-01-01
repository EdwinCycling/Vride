// One central, world-space cloud renderer and persistent, wind-drifted contrails.
// Cloud composition is derived from the same blended visualWx that drives rain,
// snow, hail, lighting and fog; no regional cloud engine is created here.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const CLOUD_TYPE_ID=Object.freeze({none:0,cumulus:1,stratocumulus:2,stratus:3,altocumulus:4,altostratus:5,cirrus:6,nimbostratus:7,cumulonimbus:8,anvil:9,stormBase:10});
// High cirrus is sparse ice, not a solid liquid-water cumulus underside.
// WMO Cloud Atlas reference: https://cloudatlas.wmo.int/en/cirrus-ci.html
// Keep the same world-space cell and sample budget, but thin, shear and
// feather its filaments so very shallow rays do not form dark solid lenses.
export const CIRRUS_OPTICS=Object.freeze({noiseScale:Object.freeze([1.45,3.8,7.2]),shear:Object.freeze([.58,.32,.24]),strand:Object.freeze([.24,.78]),feather:Object.freeze([.24,.99]),densityFloor:.085,densityGain:.63,fineWeight:.12,extinction:.00155,spanLimit:2600});

export function cloudWind(from='north',beaufort=1){
 const angle=({north:0,east:Math.PI/2,south:Math.PI,west:Math.PI*1.5})[from]??0;
 const speed=clamp(Number(beaufort)||0,0,12)*1.6;
 return {x:-Math.sin(angle)*speed,z:Math.cos(angle)*speed};
}
export function contrailLife(age){
 return {opacity:smooth(0,4,age)*(1-smooth(85,160,age)),width:12+Math.max(0,age)*.85};
}
const layer=(type,coverage,opacity=1)=>({type,coverage:clamp(coverage,0,1),opacity:clamp(opacity,0,1)});

/**
 * Resolve a stable cloud family from the already-blended ride weather.  This is
 * deliberately not a second weather simulation: regional rain, snow, hail,
 * storm and fog values enter here exactly as they enter the rest of the scene.
 */
export function cloudWeatherProfile(weather={}){
 const value=(key)=>{const n=Number(weather[key]);return Number.isFinite(n)?clamp(n,0,1):0;};
 const paint=value('paint'),stars=value('stars'),rain=value('rain'),snow=value('snow'),hail=value('hail'),storm=value('storm'),fog=Math.max(0,Number(weather.fog)||0);
 const cover=clamp(value('cloud')*(.25+.75*value('dome')),0,1);
 const empty=()=>({type:'none',coverage:0,opacity:0});
 if(paint>.55||stars>.55)return {cover:0,condition:'clear-night',layers:[empty(),empty(),empty()]};
 const layers=[empty(),empty(),empty()];
 const convective=clamp(Math.max(storm,hail*.82),0,1),precipitation=Math.max(rain,snow);
 if(convective>.16){
  layers[0]=layer('cumulonimbus',Math.max(cover*.72,.52+convective*.43),.98);
  layers[1]=layer('cumulonimbus',Math.max(cover*.84,.58+convective*.39),1);
  layers[2]=layer('anvil',Math.max(cover*.62,.34+convective*.42),.94);
  return {cover,condition:'convective',layers};
 }
 if(precipitation>.08){
  layers[0]=layer('nimbostratus',Math.max(cover*.78,.30+precipitation*.60),.98);
  layers[1]=layer('nimbostratus',Math.max(cover*.68,.24+precipitation*.59),.90);
  if(precipitation>.42)layers[2]=layer('altostratus',Math.max(.16,precipitation*.34),.56);
  return {cover,condition:snow>rain?'snow':'precipitation',layers};
 }
 if(fog>.004&&cover>.025){
  const fogAmount=clamp((fog-.003)/.019,0,1);
  layers[0]=layer('stratus',Math.max(cover*.72,.36+fogAmount*.48),.82);
  if(cover>.34)layers[1]=layer('altostratus',cover*.16,.35);
  return {cover,condition:'mist',layers};
 }
 if(cover<.025)return {cover,condition:'clear',layers};
 if(cover<.18){
  layers[0]=layer('cumulus',cover*1.28,.88);
  if(cover>.105)layers[2]=layer('cirrus',cover*.48,.38);
  return {cover,condition:'fair',layers};
 }
 if(cover<.66){
  layers[0]=layer('cumulus',cover*.94,.92);
  layers[1]=layer('altocumulus',cover*.48,.66);
  layers[2]=layer('cirrus',cover*.32,.46);
  return {cover,condition:'broken',layers};
 }
 layers[0]=layer('stratocumulus',cover*.91,.96);
 layers[1]=layer('altostratus',cover*.67,.83);
 if(cover>.9)layers[2]=layer('cirrus',cover*.11,.23);
 return {cover,condition:'overcast',layers};
}

/** Integrate cloud movement in time so a wind-direction change cannot teleport a cloud field. */
export function createCloudAdvection(){
 const velocity={low:{x:0,z:0},mid:{x:0,z:0},high:{x:0,z:0}};
 const offset={low:{x:0,z:0},mid:{x:0,z:0},high:{x:0,z:0}};
 const response={low:7,mid:20,high:48},speed={low:.72,mid:.38,high:.13};
 let lastTime=null;
 const snapshot=()=>({low:{...offset.low},mid:{...offset.mid},high:{...offset.high}});
 function update(time,from='north',beaufort=1){
  if(!Number.isFinite(time))return snapshot();
  if(lastTime===null||time<lastTime){lastTime=time;return snapshot();}
  const dt=clamp(time-lastTime,0,1.25);lastTime=time;
  const target=cloudWind(from,beaufort);
  for(const key of ['low','mid','high']){
   const mix=1-Math.exp(-dt/response[key]),v=velocity[key],o=offset[key];
   v.x+=(target.x-v.x)*mix;v.z+=(target.z-v.z)*mix;
   o.x+=v.x*dt*speed[key];o.z+=v.z*dt*speed[key];
  }
  return snapshot();
 }
 return {update,snapshot};
}
export function cloudQualityBudget(detail=55){
 const quality=clamp((Number.isFinite(Number(detail))?Number(detail):55)/100,0,1);
 const mediumBlend=smooth(.35,.55,quality),fullBlend=smooth(.70,1,quality);
 const sampleWeights=Array.from({length:10},(_,i)=>{
  const low=(i===2||i===7)?.5:0,medium=[1,4,5,8].includes(i)?.25:0;
  return (low+(medium-low)*mediumBlend)*(1-fullBlend)+.1*fullBlend;
 });
 return {quality,mediumBlend,fullBlend,sampleWeights,
  edgeWeight:sampleWeights[2],quarterWeight:sampleWeights[1],centreWeight:sampleWeights[0],
  effectiveSamples:sampleWeights.filter(weight=>weight>=.0005).length};
}

const profileKey=profile=>profile.layers.map(item=>item.type).join('|');
/** Hold a family change briefly, then cross-fade its density without moving its world-space field. */
export function createCloudProfileTransition({duration=1.4,settle=.24}={}){
 let from=null,to=null,key='',mix=1,pendingKey='',pendingSince=0,lastTime=null;
 function update(profile,time){
  if(!Number.isFinite(time))return {from:to??profile,to:to??profile,mix};
  const nextKey=profileKey(profile);
  if(!to){from=to=profile;key=nextKey;lastTime=time;return {from,to,mix:1};}
  const dt=lastTime===null||time<lastTime?0:clamp(time-lastTime,0,.25);lastTime=time;
  if(nextKey===key){pendingKey='';to=profile;mix=Math.min(1,mix+dt/Math.max(.1,duration));if(mix>=1)from=to;}
  else{
   if(pendingKey!==nextKey){pendingKey=nextKey;pendingSince=time;}
   if(mix>=1&&time-pendingSince>=settle){from=to;to=profile;key=nextKey;mix=0;pendingKey='';}
   else mix=Math.min(1,mix+dt/Math.max(.1,duration));
  }
  return {from,to,mix};
 }
 return {update,state:()=>({from,to,key,mix,pendingKey})};
}

// A tiny periodic 32^3 lattice packed into a 2D texture.  Two bilinear
// slice samples replace the very expensive in-shader 3D hash interpolation.
// A one-texel wrap gutter around every slice prevents atlas seams.
export function createCloudNoiseAtlas(T){
 const size=32,tile=34,cols=8,rows=4,w=cols*tile,h=rows*tile,data=new Uint8Array(w*h*4);
 const wrap=n=>(n+size)%size;
 const hash=(x,y,z)=>{let n=Math.imul(x+17,0x632be5ab)^Math.imul(y+71,0x85157af5)^Math.imul(z+19,0x2c1b3c6d);n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>24)&255;};
 for(let z=0;z<size;z++)for(let y=-1;y<=size;y++)for(let x=-1;x<=size;x++){
  const i=4*((Math.floor(z/cols)*tile+y+1)*w+(z%cols)*tile+x+1);data[i]=hash(wrap(x),wrap(y),z);data[i+1]=data[i+2]=0;data[i+3]=255;
 }
 const texture=new T.DataTexture(data,w,h,T.RGBAFormat);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;return texture;
}
// Deterministic regional cells, independent of graphics detail and camera view.
// Real finite ellipsoidal density proxies replace the earlier horizontal slabs.
// [horizontal spacing, base altitude, typical x/y/z radius, cluster lobes, max horizontal view]
const CELL_SPEC=Object.freeze({
 cumulus:[3600,820,840,480,690,3,15500],
 stratocumulus:[4800,820,2300,530,1900,2,19000],
 stratus:[5900,260,3000,260,2800,1,22000],
 altocumulus:[6500,3100,1200,460,1000,3,26500],
 altostratus:[9200,3400,5100,700,4600,1,34500],
 cirrus:[11500,8200,4600,210,900,1,47000],
 nimbostratus:[6300,550,3700,1300,3200,2,26000],
 cumulonimbus:[6900,780,2050,2540,1650,3,27000],
 anvil:[12500,7600,6000,460,3600,1,48500]
});
export const CLOUD_CELL_LIMIT=144;
const cellRandom=(seed,x,z,layer,index)=>{
 let n=Math.imul(x^Math.floor(seed*1009),0x632be5ab)^Math.imul(z+layer*1471,0x85157af5)^Math.imul(index+19,0x2c1b3c6d);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296;
};
export function planCloudCells(transition,camera,drift,seed,maxCells=CLOUD_CELL_LIMIT){
 const cells=new Map(),layers=['low','mid','high'];
 const merge=cell=>{const old=cells.get(cell.id);if(old)old.opacity=clamp(old.opacity+cell.opacity,0,1);else cells.set(cell.id,cell);};
 // A convective storm is one connected volume complex, not independent
 // vertical columns on each weather layer. A broad, dark, low base supports
 // overlapping cloud towers and a spreading attached ice anvil. The whole
 // storm cell drifts together; isolated high cirrus in other weather still
 // has its own much slower advection.
 // Shape reference: WMO International Cloud Atlas, Cumulonimbus (Cb),
 // https://cloudatlas.wmo.int/en/cumulonimbus-cb.html (no external textures).
 const addStorm=(profile,weight)=>{
  const [low,mid,high]=profile.layers,wind=drift.low??{x:0,z:0},spacing=11700,range=36500;
  const gx=Math.floor((camera.x-wind.x)/spacing),gz=Math.floor((camera.z-wind.z)/spacing),ring=Math.ceil(range/spacing)+1;
  for(let z=gz-ring;z<=gz+ring;z++)for(let x=gx-ring;x<=gx+ring;x++){
   const rand=i=>cellRandom(seed,x,z,0,100+i),population=smooth(-.035,.10,low.coverage-rand(0));if(population<.002)continue;
   const cx=(x+.17+.66*rand(1))*spacing+wind.x,cz=(z+.17+.66*rand(2))*spacing+wind.z;
   const horizontalDistance=Math.hypot(cx-camera.x,cz-camera.z),rangeFade=1-smooth(range*.68,range,horizontalDistance);if(rangeFade<.002)continue;
   const size=.79+.42*rand(3),baseY=420+360*rand(4),baseRy=(790+210*rand(5))*size,angle=rand(6)*Math.PI*2;
   const stormId=`storm:${x}:${z}`,base=[cx,baseY+baseRy,cz],baseRadii=[4200*size,baseRy,3650*size];
   const addPart=(component,index,layerIndex,type,kind,center,radii,opacity)=>{
    const alpha=opacity*population*rangeFade*weight;
    merge({id:`${stormId}:${component}:${index}`,stormId,component,layer:layerIndex,driftLayer:0,type,kind,center,radii,seed:rand(20+index+layerIndex*5)*31,opacity:alpha,
     selectionDistance:horizontalDistance,distance:Math.hypot(center[0]-camera.x,center[1]-camera.y,center[2]-camera.z)});
   };
   addPart('base',0,0,'cumulonimbus',CLOUD_TYPE_ID.stormBase,base,baseRadii,low.opacity);
   const coreBottom=baseY+baseRy*.72;let top=null,topRadii=null;
   for(let i=0;i<3;i++){
    const phase=angle+i*2.15,shift=i===0?0:(1100+600*rand(7+i))*size;
    const ry=(i===0?2300:1750+400*rand(10+i))*size,rx=Math.max(ry*.95,(2900+520*rand(13+i))*size),rz=Math.max(ry*.9,(2550+520*rand(16+i))*size);
    // Offset some crowns upwards, not entire narrow pillars. The main core
    // always intersects the base and is always connected to its anvil.
    const centre=[cx+Math.cos(phase)*shift,coreBottom+ry+(i===2?ry*.27:0),cz+Math.sin(phase)*shift],radii=[rx,ry,rz];
    addPart('core',i,1,'cumulonimbus',CLOUD_TYPE_ID.cumulonimbus,centre,radii,mid.opacity*Math.min(1,mid.coverage/Math.max(.01,low.coverage)));
    if(!top||centre[1]+ry>top[1]+topRadii[1]){top=centre;topRadii=radii;}
   }
   const capRy=(560+200*rand(19))*size;
   const cap=[top[0]+Math.cos(angle)*900*size,top[1]+topRadii[1]*.83+capRy*.18,top[2]+Math.sin(angle)*900*size];
   addPart('anvil',0,2,'anvil',CLOUD_TYPE_ID.anvil,cap,[6400*size,capRy,4700*size],high.opacity*Math.min(1,high.coverage/Math.max(.01,low.coverage)));
  }
 };
 const add=(profile,weight)=>{
  if(!profile||weight<.002)return;
  if(profile.condition==='convective'){addStorm(profile,weight);return;}
  for(let layerIndex=0;layerIndex<3;layerIndex++){
   const desc=profile?.layers?.[layerIndex],spec=CELL_SPEC[desc?.type];if(!spec||desc.coverage<.012)continue;
   const [spacing,altitude,rx,ry,rz,lobes,range]=spec,wind=drift[layers[layerIndex]]??{x:0,z:0};
   const gx=Math.floor((camera.x-wind.x)/spacing),gz=Math.floor((camera.z-wind.z)/spacing),ring=Math.ceil(range/spacing)+1;
   for(let z=gz-ring;z<=gz+ring;z++)for(let x=gx-ring;x<=gx+ring;x++){
    const rand=i=>cellRandom(seed,x,z,layerIndex,i);
    // Coverage opens/closes individual cells gradually; a moving camera never reseeds them.
    const population=smooth(-.035,.10,desc.coverage-rand(0));if(population<.002)continue;
    const centreX=(x+.17+.66*rand(1))*spacing+wind.x,centreZ=(z+.17+.66*rand(2))*spacing+wind.z;
    const horizontalDistance=Math.hypot(centreX-camera.x,centreZ-camera.z),rangeFade=1-smooth(range*.68,range,horizontalDistance);
    if(rangeFade<.002)continue;
    const size=.68+.64*rand(3),baseY=altitude+(rand(4)-.5)*ry*.42+(desc.type==='cumulonimbus'&&layerIndex===1?ry*1.04:desc.type==='nimbostratus'&&layerIndex===1?ry*1.31:0);
    for(let i=0;i<lobes;i++){
     const n=10+i*7,angle=rand(n)*Math.PI*2,spread=i===0?0:.32+.39*rand(n+1),scale=i===0?1:.56+.39*rand(n+2);
     // A shared base with uneven side/crown lobes gives cumulus a cauliflower silhouette.
     const ix=centreX+Math.cos(angle)*rx*spread*size,iz=centreZ+Math.sin(angle)*rz*spread*size;
     const sy=ry*size*scale*(.77+.46*rand(n+3)),iy=baseY+sy+(i===0?0:ry*.35*rand(n+4));
     const radii=[rx*size*scale*(.81+.40*rand(n+5)),sy,rz*size*scale*(.80+.42*rand(n+6))];
     const id=`${layerIndex}:${desc.type}:${x}:${z}:${i}`,opacity=desc.opacity*population*rangeFade*weight;
     const cell={id,layer:layerIndex,type:desc.type,kind:CLOUD_TYPE_ID[desc.type],center:[ix,iy,iz],radii,seed:rand(20+i)*31,opacity,
      distance:Math.hypot(ix-camera.x,iy-camera.y,iz-camera.z)};
     merge(cell);
    }
   }
  }
 };
 add(transition.from,1-transition.mix);add(transition.to,transition.mix);
 // The nearest finite volumes are retained, then depth-sorted back to front for alpha compositing.
 // Fade the last portion of the bounded list to avoid visible distant cell popping.
 const ranked=[...cells.values()].sort((a,b)=>(a.selectionDistance??a.distance)-(b.selectionDistance??b.distance)||a.id.localeCompare(b.id));
 const groups=new Map(),bounded=[],selected=new Set();
 for(const c of ranked)if(c.stormId){const group=groups.get(c.stormId)??[];group.push(c);groups.set(c.stormId,group);}
 for(const c of ranked){
  if(bounded.length>=maxCells)break;
  if(c.stormId&&selected.has(c.stormId))continue;
  const group=c.stormId?groups.get(c.stormId):[c];if(bounded.length+group.length>maxCells)continue;
  // Reserve and fade a complete storm complex as one unit. The limit must
  // never select an anvil without its core or cut away one of the lobes.
  const fade=cells.size>maxCells?1-smooth(maxCells*.83,maxCells,bounded.length+(group.length-1)*.5):1;
  for(const item of group){item.opacity*=fade;bounded.push(item);}
  if(c.stormId)selected.add(c.stormId);
 }
 return bounded.sort((a,b)=>b.distance-a.distance||a.id.localeCompare(b.id));
}

/** Ray/ellipsoid intersection in physical world coordinates (mirrors shader maths). */
export function cloudCellRayInterval(origin,direction,center,radii){
 const q=origin.map((v,i)=>(v-center[i])/radii[i]),v=direction.map((x,i)=>x/radii[i]);
 const a=v.reduce((n,x)=>n+x*x,0),b=q.reduce((n,x,i)=>n+x*v[i],0),c=q.reduce((n,x)=>n+x*x,0)-1,d=b*b-a*c;
 if(a<=0||d<=0)return null;const t0=(-b-Math.sqrt(d))/a,t1=(-b+Math.sqrt(d))/a;
 return t1>0?{entry:Math.max(0,t0),exit:t1}:null;
}

export function createRideCloudLayers(T,scene,sunDir,random=Math.random,{worldOffset={value:new T.Vector3()}}={}){
 const trails=Array.from({length:3},()=>new T.Vector4());
 const styles=Array.from({length:3},()=>new T.Vector4());
  const uniforms={uWeatherOrigin:worldOffset,uSun:{value:sunDir},uCamera:{value:new T.Vector3()},uTime:{value:0},
  uNight:{value:0},uCover:{value:0},uPaint:{value:0},uWind:{value:new T.Vector2()},
  uDriftLow:{value:new T.Vector2()},uDriftMid:{value:new T.Vector2()},uDriftHigh:{value:new T.Vector2()},
  uCloudLit:{value:new T.Vector3(1.13,1.13,1.12)},uCloudDark:{value:new T.Vector3(.49,.53,.62)},uCloudHaze:{value:new T.Vector3(.72,.79,.86)},
  uQuality:{value:.55},uSeed:{value:random()*173.17},uNoise:{value:createCloudNoiseAtlas(T)},uTrails:{value:trails},uStyles:{value:styles}};
 // A single instanced, finite proxy mesh owns all volumetric cloud cells. The
 // previous sky sphere renders only occasional contrails, never cloud density.
 const noiseGLSL=`
  uniform sampler2D uNoise;
  float noiseSlice(vec2 xy,float z){vec2 tile=vec2(mod(z,8.),floor(z/8.));return texture2D(uNoise,(tile*34.+xy+1.5)/vec2(272.,136.)).r;}
  float noise3(vec3 p){p=mod(p,32.);vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 xy=i.xy+f.xy;return mix(noiseSlice(xy,i.z),noiseSlice(xy,mod(i.z+1.,32.)),f.z);}
 `;
 uniforms.uSampleWeights={value:cloudQualityBudget(55).sampleWeights};
 const cellMeta=new T.InstancedBufferAttribute(new Float32Array(CLOUD_CELL_LIMIT*4),4);cellMeta.setUsage(T.DynamicDrawUsage);
 const cellGeometry=new T.SphereGeometry(1,20,12);cellGeometry.setAttribute('aCellMeta',cellMeta);
 const material=new T.ShaderMaterial({uniforms,side:T.BackSide,transparent:true,depthWrite:false,depthTest:true,
  vertexShader:`
   uniform vec3 uCamera,uWeatherOrigin;uniform vec2 uDriftLow,uDriftMid,uDriftHigh;
   attribute vec4 aCellMeta;varying vec3 vCellPoint,vCellEye,vCellRadii;varying vec4 vCellMeta;
   void main(){
    vec3 centre=instanceMatrix[3].xyz;
    vec2 drift=aCellMeta.w<.5?uDriftLow:aCellMeta.w<1.5?uDriftMid:uDriftHigh;centre.xz+=drift;
    vCellRadii=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vCellEye=(uCamera-centre)/vCellRadii;vCellPoint=position;vCellMeta=aCellMeta;
    vec3 world=centre+position*vCellRadii-uWeatherOrigin;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);gl_Position.z=gl_Position.w*.999999;
   }`,
  fragmentShader:`
   varying vec3 vCellPoint,vCellEye,vCellRadii;varying vec4 vCellMeta;
   uniform vec3 uSun,uCloudLit,uCloudDark,uCloudHaze;
   uniform float uTime,uNight,uPaint,uQuality,uSampleWeights[10];
   ${noiseGLSL}
   float density(vec3 p,float seed,float kind){
    float r=length(p);if(r>=1.)return 0.;
    bool cirrus=kind>5.5&&kind<6.5;
    bool layered=(kind>2.5&&kind<3.5)||(kind>4.5&&kind<7.5)||kind>8.5;
    bool stormBase=kind>9.5;
    vec3 q=p*(cirrus?vec3(${CIRRUS_OPTICS.noiseScale.join(',')}):stormBase?vec3(4.1,2.2,4.0):layered?vec3(2.2,1.5,2.4):vec3(3.1,3.8,3.3))+vec3(seed,seed*.67,seed*.38);
    // Long smooth variation along the ice filaments, narrower striations
    // across them; fixed cell-local shear (no extra noise lookups or motion).
    if(cirrus){q.z+=${CIRRUS_OPTICS.shear[0]}*p.x+${CIRRUS_OPTICS.shear[1]}*p.x*p.x;q.y+=${CIRRUS_OPTICS.shear[2]}*p.x*p.x;}
    q.x+=sin(uTime*.005+seed)*.045;
    float broad=noise3(q),fineBlend=smoothstep(.72,.94,uQuality),fine=.5;
    if(fineBlend>.001)fine=noise3(q*2.7+7.13);
    if(cirrus){
     float strand=smoothstep(${CIRRUS_OPTICS.strand.join(',')},broad+(fine-.5)*fineBlend*${CIRRUS_OPTICS.fineWeight});
     return (1.-smoothstep(${CIRRUS_OPTICS.feather.join(',')},r))*(${CIRRUS_OPTICS.densityFloor}+${CIRRUS_OPTICS.densityGain}*strand*strand);
    }
    // Erode the finite proxy deeply, rather than fading a near-perfect oval.
    // Coarse billows determine the outline at every detail level; fine detail
    // perturbs only its edge and volume interior at high detail.
    float edge=.74+(broad-.5)*(stormBase?.48:layered?.36:.58)+(fine-.5)*fineBlend*.20;
    float mass=smoothstep(-.045,.16,edge-r)*(.66+.34*broad);
    return mass*(1.-smoothstep(.88,1.,r));
   }
   void main(){
    if(vCellMeta.x<.002||uPaint>.995)discard;
    vec3 ray=normalize(vCellPoint-vCellEye);
    float b=dot(vCellEye,ray),c=dot(vCellEye,vCellEye)-1.,d=b*b-c;
    if(d<=0.)discard;float root=sqrt(d),entry=max(0.,-b-root),exit=-b+root;
    if(exit<=entry)discard;
    float span=exit-entry,metricLength=length(ray*vCellRadii),physicalSpan=span*metricLength,trans=1.;vec3 radiance=vec3(0.);float distanceHaze=smoothstep(6500.,45000.,entry*metricLength)*.34;
    vec3 sun=normalize(uSun),worldRay=normalize(ray*vCellRadii);
    float sunEdge=pow(max(0.,dot(worldRay,sun)),3.)*.14;
    bool cirrus=vCellMeta.z>5.5&&vCellMeta.z<6.5;
    // Thin sunlit ice has no dark water-cloud underside. Use the existing
    // weather lighting, neutralising excessive warm saturation at high sun;
    // the common night blend below still governs twilight/night radiance.
    vec3 iceTint=uCloudLit;
    if(cirrus){
     iceTint=max(uCloudLit,uCloudHaze*1.12);
     float iceLum=dot(iceTint,vec3(.2126,.7152,.0722));
     iceTint=mix(iceTint,vec3(iceLum)*vec3(.98,1.,1.02),.86*smoothstep(.04,.40,sun.y));
    }
    float extinction=cirrus?${CIRRUS_OPTICS.extinction}:.0030;
    float opticalSpan=cirrus?min(physicalSpan,${CIRRUS_OPTICS.spanLimit.toFixed(1)}):physicalSpan;
    for(int i=0;i<10;i++){
     float weight=uSampleWeights[i];if(weight<.0005)continue;
     vec3 p=vCellEye+ray*(entry+(float(i)+.5)*span/10.);
     float mass=density(p,vCellMeta.y,vCellMeta.z);
     float alpha=1.-exp(-mass*opticalSpan*weight*extinction*vCellMeta.x);
     vec3 radial=normalize(p/vCellRadii+vec3(.00001));
     float top=smoothstep(-.82,.8,p.y),sunward=max(0.,dot(radial,sun));
     float light=clamp(.065+.62*top+.45*sunward+sunEdge+(.30-mass)*.19,0.,1.);
     if(vCellMeta.z>9.5)light*=mix(.48,.83,top);
     vec3 colour=mix(uCloudDark,uCloudLit,light);
     colour=cirrus?mix(iceTint,uCloudHaze,distanceHaze*.48):mix(colour,uCloudHaze,distanceHaze);colour=mix(colour,mix(vec3(.021,.033,.059),vec3(.12,.16,.23),light),uNight);
     radiance+=trans*alpha*colour;trans*=1.-alpha;
     if(trans<.008)break;
    }
    float alpha=(1.-trans)*(1.-uPaint);if(alpha<.001)discard;
    gl_FragColor=vec4(radiance/max(1.-trans,.001),clamp(alpha,0.,.97));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const layerMesh=new T.InstancedMesh(cellGeometry,material,CLOUD_CELL_LIMIT);layerMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 layerMesh.name='Ride analytic volumetric cloud cells';layerMesh.count=0;layerMesh.frustumCulled=false;layerMesh.renderOrder=12;
 const trailMaterial=new T.ShaderMaterial({uniforms,side:T.BackSide,transparent:true,depthWrite:false,depthTest:true,
  vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.999999;}`,
  fragmentShader:`varying vec3 vDir;uniform vec3 uCamera;uniform float uNight,uPaint;uniform vec4 uTrails[3],uStyles[3];${noiseGLSL}
   void main(){vec3 ray=normalize(vDir);float horizon=smoothstep(.018,.15,ray.y)*(1.-uPaint);if(horizon<.001)discard;
    vec2 air=uCamera.xz+ray.xz*(max(200.,9000.-uCamera.y)/max(.025,ray.y));float trail=0.;
    for(int i=0;i<3;i++){if(uStyles[i].y<.002)continue;vec2 a=uTrails[i].xy,b=uTrails[i].zw,ab=b-a;float t=clamp(dot(air-a,ab)/max(dot(ab,ab),1.),0.,1.);float width=uStyles[i].x*(1.+(1.-t)*1.8);float wobble=(noise3(vec3(air*.001+float(i)*7.,4.7))-.5)*width*.6;float dist=length(air-mix(a,b,t))+wobble;float line=(1.-smoothstep(width*.18,width,dist))*uStyles[i].y;trail=max(trail,line*(.72+.28*noise3(vec3(air*.002,4.7))));}
    float alpha=trail*(1.-uNight*.85)*horizon;if(alpha<.001)discard;gl_FragColor=vec4(.88,.92,1.,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const trailMesh=new T.Mesh(new T.SphereGeometry(1,32,16),trailMaterial);trailMesh.name='Ride contrails only';trailMesh.frustumCulled=false;trailMesh.renderOrder=11;
 const owner=new T.Group();owner.name='Ride shared cloud and contrail owner';owner.add(trailMesh,layerMesh);scene.add(owner);
 const matrix=new T.Matrix4(),cellLayerNames=['low','mid','high'];let lastPlanAt=-Infinity,liveCells=[];
 function refreshCells(time,transition,camera,drift){
  if(time<lastPlanAt||time-lastPlanAt>=.125){
   lastPlanAt=time;liveCells=planCloudCells(transition,camera.position,drift,uniforms.uSeed.value);
   layerMesh.count=liveCells.length;
   liveCells.forEach((cell,i)=>{
    const driftLayer=cell.driftLayer??cell.layer,wind=drift[cellLayerNames[driftLayer]],c=cell.center,r=cell.radii;
    matrix.makeScale(...r).setPosition(c[0]-wind.x,c[1],c[2]-wind.z);layerMesh.setMatrixAt(i,matrix);
    cellMeta.setXYZW(i,cell.opacity,cell.seed,cell.kind,driftLayer);
   });
   layerMesh.instanceMatrix.needsUpdate=true;cellMeta.needsUpdate=true;
  }
  layerMesh.visible=layerMesh.count>0;
 }
 const events=[null,null,null],forward=new T.Vector3(),advection=createCloudAdvection(),profileTransition=createCloudProfileTransition();
 let next=0,last=null,lastProfile=null,qualityLevel=.55,qualityTime=null;
 function update(time,camera,weather={},night=0,from='north',bft=1,detail=55){
  if(!Number.isFinite(time))return;
  if(last===null||time<last){events.fill(null);next=time+8+random()*12;}
  last=time;
  const drift=advection.update(time,from,bft),profile=cloudWeatherProfile(weather),transition=profileTransition.update(profile,time);
  uniforms.uCamera.value.copy(camera.position);uniforms.uTime.value=time;uniforms.uWind.value.set(cloudWind(from,bft).x,cloudWind(from,bft).z);
  uniforms.uDriftLow.value.set(drift.low.x,drift.low.z);uniforms.uDriftMid.value.set(drift.mid.x,drift.mid.z);uniforms.uDriftHigh.value.set(drift.high.x,drift.high.z);
  uniforms.uNight.value=clamp(Number(night)||0,0,1);uniforms.uPaint.value=clamp(Number(weather.paint)||0,0,1);
  uniforms.uCover.value=profile.cover;
  const qualityTarget=cloudQualityBudget(detail).quality;
  if(qualityTime===null||time<qualityTime){qualityLevel=qualityTarget;qualityTime=time;}
  else{const qdt=clamp(time-qualityTime,0,.25);qualityLevel+=(qualityTarget-qualityLevel)*(1-Math.exp(-qdt/.55));qualityTime=time;}
  uniforms.uQuality.value=qualityLevel;uniforms.uSampleWeights.value=cloudQualityBudget(qualityLevel*100).sampleWeights;
  refreshCells(time,transition,camera,drift);
  if(Array.isArray(weather.cLit))uniforms.uCloudLit.value.fromArray(weather.cLit);
  if(Array.isArray(weather.cDark))uniforms.uCloudDark.value.fromArray(weather.cDark);
  if(Array.isArray(weather.fogCol))uniforms.uCloudHaze.value.fromArray(weather.fogCol);
  lastProfile=profile;
  if(time>=next&&uniforms.uPaint.value<.1){
   const slot=events.findIndex(e=>!e||time-e.start>=160);
   if(slot!==-1){
    camera.getWorldDirection(forward);const heading=random()*Math.PI*2,side=(random()-.5)*8000;
    const len=Math.hypot(forward.x,forward.z)||1;
    events[slot]={start:time,x:camera.position.x+forward.x/len*5500-forward.z/len*side,
     z:camera.position.z+forward.z/len*5500+forward.x/len*side,dx:Math.cos(heading)*180,dz:Math.sin(heading)*180,
     driftX:drift.high.x,driftZ:drift.high.z};
   }
   next=time+35+random()*45;
  }
  events.forEach((event,i)=>{
   if(!event){styles[i].set(1,0,0,0);return;}
   const age=time-event.start;
   if(age>=160){events[i]=null;styles[i].set(1,0,0,0);return;}
   const life=contrailLife(age),wx=drift.high.x-event.driftX,wz=drift.high.z-event.driftZ;
   trails[i].set(event.x+wx,event.z+wz,event.x+event.dx*age+wx,event.z+event.dz*age+wz);
   styles[i].set(life.width,life.opacity*.65,0,0);
  });
 }
 return {update,layer:layerMesh,owner,cloudState:()=>({profile:lastProfile,drift:advection.snapshot(),transition:profileTransition.state(),cells:liveCells.map(c=>({id:c.id,type:c.type,center:c.center,radii:c.radii,opacity:c.opacity,stormId:c.stormId,component:c.component})),sampleBudget:cloudQualityBudget(qualityLevel*100).effectiveSamples})};
}
