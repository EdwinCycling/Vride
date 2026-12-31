import {flandersSurface,flandersRoadWidth,FLANDERS_EDGE} from './flanders-climbs.mjs';
// Regional pavement is a rendering finish only. Rider contact, grades and
// rolling resistance remain the responsibility of the existing route runtime.
const WHITE_GRAVEL=1, PARIS_SETTS=2, WEATHERED_ASPHALT=3;
// Attribute-only marker. The public finish is still WEATHERED_ASPHALT, with
// identical rolling/contact behaviour and the existing shared GPU material.
const HERRIOT_ASPHALT_TINT=4,HERRIOT_GRAVEL_EDGE=5,HERRIOT_MIXED_APRON=6;
export function isHistoricHerriotRoad(segment){
 return segment.kind==='gpx-route'&&segment.id?.startsWith('herriot-')&&segment.id!=='herriot-access'&&
  (segment.roadFinish==='weathered-asphalt'||segment.roadFinish==='limestone-gravel');
}
const PIENZA_CORE=new Set(['pienza-route','pienza-close']),PIENZA_ARMS=new Set(['border-pienza-entry-south','border-pienza-return-south']);
const pienzaFinish=segment=>segment.from==='pienza-finish'||segment.to==='pienza-finish';
export const PIENZA_JOIN_RADIUS_M=35;
// Beyond the shared dust fraction, the white road should read as limestone
// rather than asphalt with a thin colour wash. Preserve the actual 35 m dust
// profile and both asphalt-arm weights; alter only visual cover near this hub.
export function whiteGravelCoverage(d,hubDistance){
 if(d<=.30||hubDistance>=PIENZA_JOIN_RADIUS_M)return d;
 const t=clamp((d-.30)/.70);return .30+.70*(1-Math.pow(1-t,2.5));
}
// One world-coordinate dusty handover: plain central apron; common dusty road
// in the immediate shared footprint; then a soft split into asphalt and gravel.
export function pienzaJunctionDressing(segment,d){
 if(!pienzaFinish(segment)||(!PIENZA_CORE.has(segment.id)&&!PIENZA_ARMS.has(segment.id)))return 0;
 const shared=.30*fade(5.5,12,d),split=fade(12,PIENZA_JOIN_RADIUS_M,d);
 return shared+(PIENZA_CORE.has(segment.id)?1-shared:-shared)*split;
}
const clamp=value=>Math.max(0,Math.min(1,value));
function fade(lo,hi,value){
 const t=clamp((value-lo)/(hi-lo));return t*t*(3-2*t);
}
export function roadDressing(segment){
 if(segment.kind==='trail'||segment.kind==='track'||segment.kind==='sand')return 0;
 if(segment.id===FLANDERS_EDGE||segment.sourceEdgeId===FLANDERS_EDGE)return PARIS_SETTS;
 if(PIENZA_CORE.has(segment.id)||(PIENZA_ARMS.has(segment.id)&&pienzaFinish(segment)))return WHITE_GRAVEL;
 if(segment.roadFinish==='limestone-gravel')return WHITE_GRAVEL;
 if(segment.roadFinish==='weathered-asphalt')return WEATHERED_ASPHALT;
 // Other roads opt in explicitly; a city name is not a pavement specification.
 return segment.roadFinish==='paris-setts'?PARIS_SETTS:0;
}
// Only established source nodes and their actual incident arms. No layout or
// geometry mutation; mixed junctions preserve the individual pavement mouths.
const HERRIOT_APRON_IDS=new Set(['herriot-darrowby','herriot-reeth','herriot-muker','herriot-buttertubs','herriot-hawes','herriot-askrigg','herriot-tan-hill','herriot-buckden','herriot-fleet-moss','herriot-park-rash']);
export function historicHerriotApronPlans(graph){
 const result=new Map();
 for(const node of graph.nodes??[]){
  if(!HERRIOT_APRON_IDS.has(node.id))continue;
  const incident=(graph.segments??[]).filter(e=>e.from===node.id||e.to===node.id);
  if(incident.length<2||incident.some(e=>!isHistoricHerriotRoad(e)&&e.id!=='herriot-access'))continue;
  const arms=incident.map(e=>{const points=e.from===node.id?e.mapPoints:[...e.mapPoints].reverse(),a=points[0],b=points.find(p=>Math.hypot(p[0]-a[0],p[1]-a[1])>=6)??points.at(-1),d=Math.hypot(b[0]-a[0],b[1]-a[1]);return d>0?{id:e.id,tx:(b[0]-a[0])/d,tz:(b[1]-a[1])/d,half:(e.roadWidthMeters??6)/2,type:e.id==='herriot-access'?'legacy':e.roadFinish==='limestone-gravel'?'gravel':'ash'}:null;});
  if(arms.some(a=>!a)||!arms.some(a=>a.type==='ash'))continue;
  result.set(node.id,{id:node.id,x:node.x,z:node.y,arms});
 }
 return result;
}
export function historicHerriotApronWeights(plan,x,z){
 const dx=x-plan.x,dz=z-plan.z,r=Math.hypot(dx,dz);if(r<.1)return [0,0];
 const arm=plan.arms.map(a=>({...a,along:dx*a.tx+dz*a.tz,lateral:Math.abs(dx*a.tz-dz*a.tx)})).sort((a,b)=>b.along-a.along)[0];
 if(!arm||arm.along<=0||arm.type==='ash')return [0,0];
 const mouth=(1-fade(arm.half,arm.half+1.25,arm.lateral))*fade(.35,.8,arm.along/r);
 return arm.type==='gravel'?[mouth*fade(0,10,arm.along),0]:[0,mouth*fade(0,18,arm.along)];
}
export function historicHerriotApronAttribute(plan,position,offsetX=0,offsetZ=0){
 const out=new Float32Array(position.length/3*4);
 for(let i=0;i<position.length;i+=3){const [gravel,legacy]=historicHerriotApronWeights(plan,position[i]+offsetX,position[i+2]+offsetZ);out.set([gravel,legacy,1,HERRIOT_MIXED_APRON],i/3*4);}
 return out;
}
export function roadRenderDressing(segment,historicalAprons){return segment.id==='herriot-access'&&historicalAprons?.has('herriot-darrowby')?WEATHERED_ASPHALT:roadDressing(segment);}
export function roadDressingAttribute(segment, uv, width, length,{positions,junctionCenter,historicalAprons}={}){
 const out=new Float32Array(uv.length*2),kind=roadRenderDressing(segment,historicalAprons);
 if(!kind)return out;
 const historic=isHistoricHerriotRoad(segment),access=segment.id==='herriot-access'&&historicalAprons?.has('herriot-darrowby'),mixedGravel=historic&&kind===WHITE_GRAVEL&&historicalAprons?.size;
 const visualKind=access||kind===WEATHERED_ASPHALT&&historic?HERRIOT_ASPHALT_TINT:mixedGravel?HERRIOT_GRAVEL_EDGE:kind;
 for(let i=0;i<uv.length;i+=2){
  const metres=uv[i+1]*10;
  const station=length>0?metres/length*segment.lengthMeters:0;
  const flanders=segment.id===FLANDERS_EDGE||segment.sourceEdgeId===FLANDERS_EDGE;
  let weight=flanders?(flandersSurface(segment,station)?.stone??0):PIENZA_ARMS.has(segment.id)?0:fade(1,11,Math.min(metres,length-metres));
  if(historicalAprons?.size){
   const start=historicalAprons.get(segment.from),end=historicalAprons.get(segment.to);
   if(access)weight=1-fade(0,18,segment.to==='herriot-darrowby'?length-metres:metres);
   else if(historic&&kind===WEATHERED_ASPHALT){if(start&&metres<11||end&&length-metres<11)weight=1;}
   else if(mixedGravel){const plan=metres<length-metres?start:end;if(plan&&Math.min(metres,length-metres)<12&&positions){const j=i/2*3;weight=historicHerriotApronWeights(plan,positions[j],positions[j+2])[0];}}
  }
  if(kind===WHITE_GRAVEL&&pienzaFinish(segment)&&positions&&junctionCenter){
   const j=i/2*3,d=Math.hypot(positions[j]-junctionCenter[0],positions[j+2]-junctionCenter[1]);
   if(d<PIENZA_JOIN_RADIUS_M||PIENZA_ARMS.has(segment.id))weight=pienzaJunctionDressing(segment,d);
  }
  out.set([uv[i]*(flanders?flandersRoadWidth(segment,station,width):segment.roadFinish==='limestone-gravel'?7:width),metres,weight,visualKind],i*2);
 }
 return out;
}

const gravelSize=[5.12,5.12], settSize=[4.48,4.80];
const wrap=(n,len)=>((n%len)+len)%len;
function grain(x,y,salt=0){
 let n=Math.imul(x,0x632be5ab)^Math.imul(y,0x85157af5)^Math.imul(salt,0x2c1b3c6d);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,y,count,salt){
 const xx=x*count,yy=y*count,ix=Math.floor(xx),iy=Math.floor(yy);
 const u=fade(0,1,xx-ix),v=fade(0,1,yy-iy);
 const a=grain(wrap(ix,count),wrap(iy,count),salt), b=grain(wrap(ix+1,count),wrap(iy,count),salt);
 const c=grain(wrap(ix,count),wrap(iy+1,count),salt), d=grain(wrap(ix+1,count),wrap(iy+1,count),salt);
 return a+(b-a)*u+((c+(d-c)*u)-(a+(b-a)*u))*v;
}
const STONE_CELLS=96;
const stones=Array.from({length:STONE_CELLS**2},(_,i)=>{
 const x=i%STONE_CELLS,y=Math.floor(i/STONE_CELLS),size=.08+.27*grain(x,y,14);
 const angle=grain(x,y,17)*Math.PI;
 return {on:grain(x,y,5)>.23,x:.17+.66*grain(x,y,8),y:.17+.66*grain(x,y,11),
  invSize:1/size,s:Math.sin(angle),c:Math.cos(angle),tone:grain(x,y,30)};
});
const settBands=Array.from({length:24},(_,j)=>{
 const rowShift=j%2==0?0:.49;
 const widthScale=.78+.44*grain(j,9,65);
 return {rowShift,widthScale};
});
function gravelPixel(u,v,x,y,out){
 const dust=noise(u,v,17,1), packed=noise(u,v,7,5), micro=grain(x,y,39);
 const cells=STONE_CELLS, xx=u*cells,yy=v*cells, ix=Math.floor(xx),iy=Math.floor(yy);
 let closest=2, tone=.5;
 // One angular inclusion in most cells, with enough jitter to hide the strata.
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const cx=ix+dx,cy=iy+dy,wx=wrap(cx,cells),wy=wrap(cy,cells);
  const pebble=stones[wy*cells+wx];
  if(!pebble.on)continue;
  const px=xx-(cx+pebble.x),py=yy-(cy+pebble.y);
  const a=Math.abs(px*pebble.c-py*pebble.s),b=Math.abs(px*pebble.s+py*pebble.c)*.68;
  const d=(Math.max(a,b)+.36*Math.min(a,b))*pebble.invSize;
  if(d<closest){closest=d;tone=pebble.tone;}
 }
 const stone=1-fade(.69,1.22,closest), pit=(1-fade(1,1.38,closest))-stone;
 const stoneTone=15+(tone-.45)*61;
 const lum=(dust-.50)*23+(packed-.50)*18+(micro-.5)*16+stone*stoneTone-pit*13;
 out[0]=200+lum;out[1]=183+lum*.95;out[2]=148+lum*.91+stone*7;
 out[3]=72+stone*101-pit*18+dust*32+micro*13;
}
function settPixel(u,v,x,y,out){
 // Granite setts measure around 14 cm across a row and 20 cm along the road.
 // Stagger the bond; hand-dressed corners and widths differ from sett to sett.
 const uy=v*24+.10*noise(u,v,7,31)+.032*noise(u,v,34,32);
 const ry=Math.floor(uy), yPart=uy-ry, row=wrap(ry,24);
 const {rowShift,widthScale}=settBands[row];
 const ux=u*32+rowShift+.20*noise(u,v,14,34);
 const rx=Math.floor(ux), xPart=ux-rx, col=wrap(rx,32);
 const dim=.08*(grain(col,row,36)-.5)*widthScale;
 const dx=Math.abs(xPart-.5+dim),dy=Math.abs(yPart-.5);
 const rounded=Math.max(dx,dy)+.23*Math.max(0,Math.min(dx,dy)-.25);
 const edge=.465+(grain(col,row,51)-.5)*.032+.043*(noise(u,v,53,85)-.5);
 const face=1-fade(edge-.068,edge+.014,rounded);
 const cap=face*fade(0,1,1-Math.hypot(dx,dy)*.72);
 const fleck=grain(x,y,57)-.5, mineral=noise(u,v,101,110)-.5;
 const stone=grain(col,row,61)-.5, hue=grain(col,row,68)-.5;
 const macro=noise(u,v,5,45)-.5;
 const mortar=81+macro*15+fleck*16;
 const lum=132+34*stone+16*macro+13*fleck+24*mineral+6*cap;
 out[0]=mortar+(lum+hue*20-mortar)*face;
 out[1]=mortar+(lum+hue*6-1-mortar)*face;
 out[2]=mortar-4+(lum-hue*16-1-mortar)*face;
 out[3]=45+face*(120+24*stone+20*cap+16*mineral)+fleck*10;
}
function texturePair(THREE,shadePixel,anisotropy,size){
 const [color,height]=Array.from({length:2},()=>document.createElement('canvas'));
 color.width=color.height=height.width=height.height=size;
 const colorContext=color.getContext('2d'),heightContext=height.getContext('2d');
 const ci=colorContext.createImageData(size,size),bi=heightContext.createImageData(size,size);
 const sample=new Float32Array(4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4;
  shadePixel(x/size,1-y/size,x,y,sample);
  ci.data[i]=sample[0];ci.data[i+1]=sample[1];ci.data[i+2]=sample[2];ci.data[i+3]=255;
  bi.data[i]=bi.data[i+1]=bi.data[i+2]=sample[3];bi.data[i+3]=255;
 }
 colorContext.putImageData(ci,0,0);heightContext.putImageData(bi,0,0);
 return [color,height].map((image,index)=>{
  const tex=new THREE.CanvasTexture(image);
  tex.colorSpace=index===0?THREE.SRGBColorSpace:THREE.NoColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.anisotropy=Math.min(8,anisotropy);
  return tex;
 });
}
const vertHeader='attribute vec4 aRoadDressing; varying vec4 vRoadDressing; varying vec2 vRoadWorld;\n';
const fragHeader=`
varying vec4 vRoadDressing;
varying vec2 vRoadWorld;
uniform sampler2D roadFinishAlbedo, roadFinishBump;
uniform float localRoadDetail;
uniform vec2 roadFinishJunctionCenter;
float whiteGravelVisualCoverage(float d,float hubDistance){
 if(d<=.30||hubDistance>=35.)return d;
 float t=clamp((d-.30)/.70,0.,1.);
 return .30+.70*(1.-pow(1.-t,2.5));
}
float regionalHash(vec2 xy){
 vec3 p=fract(vec3(xy.xyx)*.1031);
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float regionalCloud(vec2 xy){
 vec2 cell=floor(xy),f=fract(xy);
 f=f*f*(3.-2.*f);
 return mix(mix(regionalHash(cell),regionalHash(cell+vec2(1.,0.)),f.x),
  mix(regionalHash(cell+vec2(0.,1.)),regionalHash(cell+vec2(1.,1.)),f.x),f.y);
}
// World-metre grain with derivative filtering. No road-centre texture axis,
// no periodic tile repeat, and no high-frequency pattern when distant.
float historicFilteredCloud(vec2 world,float frequency){
 vec2 uv=world*frequency;
 float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
 return mix(regionalCloud(uv),.5,smoothstep(.35,1.05,footprint));
}
// Angular 2–3 cm aggregate cells, individually offset and varied. Smooth
// only the projected edge and fade sub-pixel cells; no long cracks or lines.
float historicSharpAggregate(vec2 world){
 vec2 uv=world*38.,cell=floor(uv),f=fract(uv)-.5;
 float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
 float tone=regionalHash(cell+vec2(4.,39.));
 vec2 off=(vec2(regionalHash(cell+vec2(17.,8.)),regionalHash(cell+vec2(39.,7.)))-.5)*.24;
 vec2 p=abs(f-off);
 float angular=max(p.x,p.y)+.31*min(p.x,p.y);
 float size=.22+.13*regionalHash(cell+vec2(16.,27.));
 float pebble=1.-smoothstep(size-.045,size+.09,angular);
 float value=(tone-.39)*pebble;
 return value*(1.-smoothstep(.26,.9,footprint));
}
vec3 historicHerriotMacadam(vec2 world,float detail){
 float broad=historicFilteredCloud(world,.065);
 float worn=historicFilteredCloud(world+vec2(23.8,-7.3),.47);
 float packed=historicFilteredCloud(world,2.4);
 float gravel=historicSharpAggregate(world+vec2(17.2,36.1));
 // Warm ash-grey tar-bound aggregate, with subtle limestone dust and repairs.
 // Values are linear reflectance, not modern line markings.
 float weathering=.84+.30*broad+.13*(worn-.5)+.09*(packed-.5);
 float fines=gravel*mix(.36,.85,detail);
 float repairs=smoothstep(.68,.84,broad*.62+worn*.38)*.09;
 return vec3(.102,.142,.153)*(weathering+fines-repairs);
}
vec3 dressedNormal(vec3 surf,vec3 base,float heightField){
 vec3 dx=dFdx(surf),dy=dFdy(surf);
 vec3 a=cross(dy,base), b=cross(base,dx);
 float det=dot(dx,a);
 return normalize(abs(det)*base-sign(det)*(dFdx(heightField)*a+dFdy(heightField)*b)+base*1e-8);
}
`;
const fragColor=`
#include <color_fragment>
float dressing=vRoadDressing.z, finish=vRoadDressing.w;
bool historicGravel=finish>4.5&&finish<5.5, historicApron=finish>5.5;
float surfaceCoverage=historicGravel?dressing:(finish>.5&&finish<1.5)?whiteGravelVisualCoverage(dressing,length(vRoadWorld-roadFinishJunctionCenter)):dressing;
vec2 regionalUV=vec2(0.);
if (finish>.5 && (dressing>.0001||historicGravel||historicApron)) {
 vec2 axis=vRoadDressing.xy;
 if(historicApron){
  // Each shared fan has a single geometry owner; interpolate the actual arm
  // weights, leaving grey core and soft limestone/legacy mouth transitions.
  vec3 ash=historicHerriotMacadam(vRoadWorld,localRoadDetail)*diffuse;
  vec3 lime=texture2D(roadFinishAlbedo,vRoadWorld/vec2(${gravelSize.join(',')})).rgb*(1.02+.13*(regionalCloud(vRoadWorld*.095)-.5));
  vec3 legacy=diffuseColor.rgb;
  diffuseColor.rgb=mix(mix(ash,lime,axis.x),legacy,axis.y);
 }else if(finish<1.5||historicGravel){
  // World-locked gravel never stretches in corners. Compacted wheel
  // tracks follow the road, wander a little and fade in and out.
  regionalUV=vRoadWorld/vec2(${gravelSize.join(',')});
  vec3 limestone=texture2D(roadFinishAlbedo,regionalUV).rgb;
  float drift=.12*sin(axis.y*.081)+.07*sin(axis.y*.32);
  vec2 wheel=(axis.xx-vec2(2.,4.9)-drift)/vec2(.53,.56);
  float tread=exp(-wheel.x*wheel.x)+exp(-wheel.y*wheel.y);
  float gravelClusters=regionalCloud(vRoadWorld*.43);
  float hubDust=1.-smoothstep(12.,35.,length(vRoadWorld-roadFinishJunctionCenter));
  float lane=tread*(.46+.33*regionalCloud(vec2(axis.y*.085,1.3)))*(1.-hubDust);
  float edge=smoothstep(.05,.70,min(axis.x,7.-axis.x)+.22*(gravelClusters-.5));
  edge=mix(edge,1.,hubDust);
  vec3 packedDust=vec3(.554,.467,.329)*(.89+.22*gravelClusters);
  limestone=mix(limestone,packedDust,lane*.63);
  limestone*=.94+.08*edge+.13*(regionalCloud(vRoadWorld*.095)-.5);
  limestone=mix(limestone,limestone*vec3(.77,.74,.68),(1.-edge)*.45);
  vec3 underlying=historicGravel?historicHerriotMacadam(vRoadWorld,localRoadDetail)*diffuse:diffuseColor.rgb;
  diffuseColor.rgb=mix(underlying,limestone,surfaceCoverage);
 }else if(finish<2.5){
  regionalUV=axis/vec2(${settSize.join(',')});
  vec3 granite=texture2D(roadFinishAlbedo,regionalUV).rgb;
  // Large patches vary independently from the metre-scale pattern.
  float patina=sin(vRoadWorld.x*.19+vRoadWorld.y*.13)*sin(vRoadWorld.y*.092-vRoadWorld.x*.12);
  granite*=.97+.19*patina;
  diffuseColor.rgb=mix(diffuseColor.rgb,granite,dressing);
 }else{
  float broad=regionalCloud(vRoadWorld*.046);
  float repairs=smoothstep(.57,.72,regionalCloud(vRoadWorld*.19)+.13*(broad-.5));
  vec3 patina=diffuseColor.rgb*(.91+.16*broad-.10*repairs);
  // Historical Dales only: replace the old dark, periodic cracked atlas
  // instead of desaturating it. Preserve the existing endpoint blend.
  if(finish>3.5)patina=historicHerriotMacadam(vRoadWorld,localRoadDetail)*diffuse;
  diffuseColor.rgb=mix(diffuseColor.rgb,patina,dressing);
 }
}
`;
const fragNormal=`
vec3 unpaintedRoadNormal=normal;
#include <normal_fragment_maps>
float roadHeight=0.;
if (finish>.5 && (finish<2.5||historicGravel||historicApron) && dressing>.0001 && localRoadDetail>.3) {
 if(historicApron)roadHeight=.008*texture2D(roadFinishBump,vRoadWorld/vec2(${gravelSize.join(',')})).r*vRoadDressing.x;
 else if(finish<1.5||historicGravel)roadHeight=.008*texture2D(roadFinishBump,regionalUV).r;
 else roadHeight=.023*texture2D(roadFinishBump,regionalUV).r;
}
if(historicApron){
 vec3 base=normalize(mix(unpaintedRoadNormal,normal,vRoadDressing.y));
 float historicHeight=historicSharpAggregate(vRoadWorld+vec2(17.2,36.1))*.0018*localRoadDetail;
 normal=dressedNormal(-vViewPosition,base,roadHeight+historicHeight*(1.-vRoadDressing.x)*(1.-vRoadDressing.y));
}else if(historicGravel){
 float historicHeight=historicSharpAggregate(vRoadWorld+vec2(17.2,36.1))*.0018*localRoadDetail;
 normal=dressedNormal(-vViewPosition,unpaintedRoadNormal,roadHeight*surfaceCoverage+historicHeight*(1.-surfaceCoverage));
}else if(finish>.5 && finish<2.5 && dressing>.0001){
 vec3 base=mix(normal,unpaintedRoadNormal,surfaceCoverage);
 // Ordinary surfaces keep their existing asphalt normals. The bump field is
 // filtered by the texture mip chain, so distant setts won't shimmer.
 normal=dressedNormal(-vViewPosition,base,roadHeight*surfaceCoverage);
}else if(finish>3.5&&dressing>.0001){
 // The inherited asphalt scan's repeating crack normal must fade away along
 // with its colour. Reintroduce only sub-centimetre filtered aggregate relief.
 vec3 base=normalize(mix(normal,unpaintedRoadNormal,dressing));
 float historicHeight=historicSharpAggregate(vRoadWorld+vec2(17.2,36.1))*.0018*localRoadDetail;
 normal=dressedNormal(-vViewPosition,base,historicHeight*dressing);
}
`;
export function installWorldRoadDressing(THREE,material,{finish,anisotropy=4,detail=30,junctionCenter=[1e8,1e8],worldPosition=false}={}){
 if(![WHITE_GRAVEL,PARIS_SETTS,WEATHERED_ASPHALT].includes(finish))throw new Error('Unknown regional pavement finish');
 const previous=material.onBeforeCompile, oldKey=material.customProgramCacheKey?.();
 const localRoadDetail={value:Math.max(0,Math.min(1,detail/100))};
 let maps;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  maps??=finish===WEATHERED_ASPHALT?[null,null]:finish===WHITE_GRAVEL
    ?texturePair(THREE,gravelPixel,anisotropy,1024)
    :texturePair(THREE,settPixel,anisotropy,512);
  const [roadFinishAlbedo,roadFinishBump]=maps;
  Object.assign(shader.uniforms,{roadFinishAlbedo:{value:roadFinishAlbedo},roadFinishBump:{value:roadFinishBump},localRoadDetail,roadFinishJunctionCenter:{value:new THREE.Vector2(...junctionCenter)}});
  shader.vertexShader=vertHeader+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vRoadDressing=aRoadDressing;
   vRoadWorld=${worldPosition?'(modelMatrix*vec4(position,1.)).xz':'position.xz'};
  `);
  shader.fragmentShader=fragHeader+shader.fragmentShader
   .replace('#include <color_fragment>',fragColor)
   .replace('#include <normal_fragment_maps>',fragNormal)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor, (finish<1.5||historicGravel)?.96:finish<2.5?.81:.91,surfaceCoverage);
   `);
 };
 material.customProgramCacheKey=()=>oldKey+'|regional-pavement-v8|'+finish+(worldPosition?'|world-apron':'');
 return {setDetail(value){localRoadDetail.value=Math.max(0,Math.min(1,value/100));}};
}
