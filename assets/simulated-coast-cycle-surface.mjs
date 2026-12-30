import {COAST_DUNE_VERGE_META as fineMeta,COAST_DUNE_VERGE_RLE as fineRLE} from './simulated-coast-dune-verge-source.mjs?v=1';
import {COAST_CYCLE_META as meta,COAST_CYCLE_RUNS as runs} from './simulated-coast-cycle-source.mjs?v=1';
// Keep the exact existing matched CC0 aggregate and paint suppression. Only
// source-classified unpainted coastal asphalt opts into the maintained bake;
// unsupported road, brick paving and failed scan loads retain their old path.
export function coastCyclePlainAsphaltOptions(aggregate,maintained=false){
 return {...(aggregate?{scan:aggregate.diffuse,suppressHarshCracks:true}:{}),centerLine:false,edgeLines:false,maintainedSurface:!!aggregate&&maintained};
}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// Public BGT type classification is attached to existing road surface only.
// A source width changes appearance, never control points, collision, station,
// gradient, contact, trainer load or virtual ribbon width.
export function createCoastCycleSurface(origin){if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;const grid=new Map(),cell=16,key=(i,j)=>i+':'+j;
 for(const row of runs){const local=row.points.map(([e,n])=>[e-origin[0],origin[1]-n]),s=[0];for(let i=1;i<local.length;i++)s.push(s[i-1]+Math.hypot(local[i][0]-local[i-1][0],local[i][1]-local[i-1][1]));for(let i=1;i<local.length;i++){const a=local[i-1],b=local[i],len=s[i]-s[i-1];if(len<.001)continue;const seg={a,b,len,along:s[i-1],length:s.at(-1),type:row.class,width:row.widthM};for(let x=Math.floor((Math.min(a[0],b[0])-2)/cell);x<=Math.floor((Math.max(a[0],b[0])+2)/cell);x++)for(let z=Math.floor((Math.min(a[1],b[1])-2)/cell);z<=Math.floor((Math.max(a[1],b[1])+2)/cell);z++){const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(seg);}}}
 function at(x,z){const matches=[];for(const seg of grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){const dx=seg.b[0]-seg.a[0],dz=seg.b[1]-seg.a[1],t=Math.max(0,Math.min(1,((x-seg.a[0])*dx+(z-seg.a[1])*dz)/(seg.len*seg.len))),d=Math.hypot(x-seg.a[0]-t*dx,z-seg.a[1]-t*dz);if(d>1.8)continue;const along=seg.along+t*seg.len,fade=smooth(0,8,Math.min(along,seg.length-along));if(fade<=.001)continue;matches.push({type:seg.type,width:seg.width,weight:fade*(1-smooth(1.0,1.8,d)),d});}if(!matches.length)return null;matches.sort((a,b)=>a.d-b.d||b.weight-a.weight);const best=matches[0];if(matches.some(m=>m.type!==best.type&&m.d<=best.d+.35&&m.weight>.2))return null;return best;}
 return {at,meta};}
export function attachCoastCycleSurface(T,geometry,points,source,physicalWidth){if(!source||geometry.attributes.position.count!==points.length*2||!Number.isFinite(physicalWidth))return null;const info=new Float32Array(points.length*6);let count=0,asphalt=0,pavers=0,minWidth=Infinity,maxWidth=0,coveredM=0;for(let i=0;i<points.length;i++){const p=points[i],v=source.at(p.x,p.z);if(!v)continue;const width=Math.max(1.5,Math.min(physicalWidth-.25,v.width));if(v.weight>.1){count++;if(v.type===1)asphalt++;if(v.type===2)pavers++;minWidth=Math.min(minWidth,width);maxWidth=Math.max(maxWidth,width);if(i)coveredM+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z)*v.weight;}for(let j=0;j<2;j++)info.set([v.weight,v.type,width/physicalWidth],i*6+j*3);}
 geometry.setAttribute('aCoastCycle',new T.BufferAttribute(info,3));return {rows:count,asphalt,pavers,minWidth,maxWidth,coveredM,physicalWidth,visualOnly:true,physicalRoadChanged:false};}
export function patchCoastCycleSurface(shader,plainMap,gravelMap,physicalWidth,enabled={value:1},geometryWidth=false){shader.uniforms.uCoastCyclePlain={value:plainMap};shader.uniforms.uCoastCycleGravel={value:gravelMap};shader.uniforms.uCoastCycleWidth={value:physicalWidth};shader.uniforms.uCoastCycleEnabled=enabled;shader.vertexShader='attribute vec3 aCoastCycle; varying vec3 vCoastCycle; varying float vCoastCycleAcross;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vCoastCycle=aCoastCycle; vCoastCycleAcross=uv.x;');shader.fragmentShader='uniform sampler2D uCoastCyclePlain,uCoastCycleGravel; uniform float uCoastCycleWidth,uCoastCycleEnabled; varying vec3 vCoastCycle; varying float vCoastCycleAcross;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 if(uCoastCycleEnabled>.5&&vCoastCycle.x>.001){
   vec3 basePainted=texture2D(map,vMapUv).rgb,plain=texture2D(uCoastCyclePlain,vMapUv).rgb;
   vec3 cycleColor=plain*vec3(.93,.99,1.04);
   float pavers=smoothstep(1.25,1.75,vCoastCycle.y);
   vec2 pav=vWp.xz/vec2(.21,.105);pav.x+=.5*mod(floor(pav.y),2.);
   vec2 edge=min(fract(pav),1.-fract(pav));float seam=(1.-smoothstep(.025,.075,min(edge.x,edge.y)))*(1.-smoothstep(.12,1.0,max(fwidth(pav.x),fwidth(pav.y))));
   float pale=dot(texture2D(uCoastCycleGravel,vWp.xz*.60).rgb,vec3(.333));
   vec3 paved=mix(vec3(.30,.27,.25),vec3(.42,.39,.35),clamp(pale*1.35,0.,1.))*(1.-.26*seam);
   cycleColor=mix(cycleColor,paved,pavers);
   // Preserve the actual visual ribbon footprint. The source-width central
   // cycleway is contrasted with neutral unmarked aggregate margins, not an
   // inferred physical edge or a new collision boundary.
   float shoulder=smoothstep(-.10,.23,(abs(vCoastCycleAcross-.5)-vCoastCycle.z*.5)*uCoastCycleWidth);
   vec3 neutralMargin=mix(plain*.82,vec3(.35,.34,.29)*(.8+.34*pale),.42);
   vec3 color=${geometryWidth?'cycleColor':'mix(cycleColor,neutralMargin,shoulder)'};
   diffuseColor.rgb*=mix(vec3(1.),color/max(basePainted,vec3(.025)),vCoastCycle.x);
 }
 `);}

// Conservative geometry width envelope: a source gap, implausibly narrow
// source corridor, or run taper keeps nominal width. Width changes can only
// be broadened by neighbouring rows, never narrowed into an unknown region.
export function planCoastCycleWidths(points,source,{halfWidth=3.5,minWidth=2.5,maxSlope=.09,excludeAtRow=null}={}){
 const n=points.length,half=new Float64Array(n),desired=new Float64Array(n),sourceWidth=new Float64Array(n),sourceType=new Uint8Array(n),weight=new Float64Array(n),dist=new Float64Array(n);let narrowM=0,fullSourceM=0,sourceTooNarrowM=0,min=halfWidth*2,slope=0;
 for(let i=0;i<n;i++){const p=points[i],v=source?.at(p.x,p.z);if(i)dist[i]=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);if(v&&v.width<minWidth)sourceTooNarrowM+=dist[i];const ok=v&&v.width>=minWidth&&v.width<=5&&!excludeAtRow?.(i);desired[i]=half[i]=ok?halfWidth+(v.width/2-halfWidth)*v.weight:halfWidth;if(ok){sourceWidth[i]=v.width;sourceType[i]=v.type;weight[i]=v.weight;}}
 for(let i=1;i<n;i++)half[i]=Math.max(half[i],half[i-1]-maxSlope*dist[i]);for(let i=n-2;i>=0;i--)half[i]=Math.max(half[i],half[i+1]-maxSlope*dist[i+1]);
 for(let i=0;i<n;i++){min=Math.min(min,half[i]*2);if(half[i]<halfWidth-.05)narrowM+=dist[i];if(weight[i]>.95&&Math.abs(half[i]*2-sourceWidth[i])<.10)fullSourceM+=dist[i];if(i&&dist[i]>.001)slope=Math.max(slope,Math.abs(half[i]-half[i-1])/dist[i]);}
 const halfAtRow=i=>half[Math.max(0,Math.min(n-1,i))], shoulderAtRow=i=>halfAtRow(i)+.55;return {half,desired,sourceWidth,sourceType,weight,halfAtRow,shoulderAtRow,isNarrowAtRow:i=>halfAtRow(i)<halfWidth-.01,stats:{narrowM,fullSourceM,sourceTooNarrowM,minWidth:min,maxSlope:slope,nominalWidth:halfWidth*2,sourceWidthMinimum:minWidth,routeChanged:false}};
}

// Physical source-width road uses the entire narrowed mesh as pavement; the
// old asphalt-strip illusion remains only in the held visual review artifact.
export function attachCoastCycleGeometryMaterial(T,geometry,points,plan){if(!plan||geometry.attributes.position.count!==points.length*2)return null;const info=new Float32Array(points.length*6);for(let i=0;i<points.length;i++){const width=plan.sourceWidth[i],fraction=width>0?(3.5-plan.half[i])/(3.5-width/2):0,w=Math.max(0,Math.min(1,fraction));for(let j=0;j<2;j++)info.set([w,plan.sourceType[i],1],i*6+j*3);}geometry.setAttribute('aCoastCycle',new T.BufferAttribute(info,3));return {...plan.stats,physicalRoadChanged:true,centerlineChanged:false,gradeChanged:false};}
export function coastCycleLegacyShoulderIndices(indices,plan){const keep=[];let omittedSpans=0;for(let i=0;i<indices.length/6;i++){if(plan.isNarrowAtRow(i)||plan.isNarrowAtRow(i+1)){omittedSpans++;continue;}for(let j=0;j<6;j++)keep.push(indices[i*6+j]);}return {indices:new Uint32Array(keep),omittedSpans};}

// Local fine source witness is not a new road or habitat layer. It only
// disambiguates the deliberately all-touched 8m pavement raster within its
// certified BGT dune interior, and only for the existing redundant ribbon.
export function createCoastFineDuneVerge(origin){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return null;
 const {boundsRD:[E,N,E1,N1],stepM:step,width,height}=fineMeta,packed=Uint8Array.from(atob(fineRLE),c=>c.charCodeAt(0)),cells=new Uint8Array(width*height);let n=0;
 for(let i=0;i<packed.length;i+=2){if(!packed[i]||packed[i+1]>1||n+packed[i]>cells.length)return null;cells.fill(packed[i+1],n,n+packed[i]);n+=packed[i];}
 if(n!==cells.length)return null;
 return (x,z)=>{const e=x+origin[0],north=origin[1]-z;if(!Number.isFinite(e)||!Number.isFinite(north)||e<E||e>=E1||north<=N||north>N1)return false;return cells[Math.floor((N1-north)/step)*width+Math.floor((e-E)/step)]===1;};
}
// The legacy decorative ribbon extends beyond the actual gravel shoulder and
// can float over restored dune relief. Suppress only the original span whose
// solid shoulder was actually emitted, away from bridge decks, and whose
// identical outer edge is BGT-mapped dune at both ends and midpoint.
// This receives the already narrowed legacy indices; source row IDs are
// recovered from the original index values, not the compacted array offset.
export function coastDuneLegacyShoulderIndices(indices,{side,positions,shoulderSpans,bridgeRows,habitatAt,fineDuneAt=null}={}){
 const unchanged={indices,omittedSpans:0};
 if(![-1,1].includes(side)||!positions||!shoulderSpans||!bridgeRows||typeof habitatAt!=='function'||positions.count!==2*(shoulderSpans.length+1)||bridgeRows.length!==shoulderSpans.length+1||indices.length%6)return unchanged;
 const keep=[],outer=side<0?0:1,bit=side<0?1:2,coarseDune=c=>c===1||c===2||c===3;
 const edgeDune=(x,z,xx,zz)=>{
  const classes=[habitatAt(x,z),habitatAt(xx,zz),habitatAt((x+xx)/2,(z+zz)/2)];
  if(classes.every(coarseDune))return true;
  if(!fineDuneAt||classes.some(c=>!coarseDune(c)&&c!==9)||!fineDuneAt(x,z)||!fineDuneAt(xx,zz)||!fineDuneAt((x+xx)/2,(z+zz)/2))return false;
  // New corrections require the complete outer edge to be fine-certified,
  // not just endpoints: never bridge a short mapped/non-dune gap in a span.
  const n=Math.max(1,Math.ceil(Math.hypot(xx-x,zz-z)/.25));
  for(let i=0;i<=n;i++){const t=i/n,a=x+(xx-x)*t,b=z+(zz-z)*t,c=habitatAt(a,b);if((!coarseDune(c)&&c!==9)||fineDuneAt(a,b)!==true)return false;}
  return true;
 };let omittedSpans=0;
 for(let k=0;k<indices.length;k+=6){
  const a=indices[k],i=a/2;
  if(!Number.isInteger(i)||i<0||i>=shoulderSpans.length||indices[k+1]!==a+1||indices[k+2]!==a+2||indices[k+3]!==a+1||indices[k+4]!==a+3||indices[k+5]!==a+2)return unchanged;
  if((shoulderSpans[i]&bit)&&!bridgeRows[i]&&!bridgeRows[i+1]){
   const u=a+outer,v=u+2,x=positions.getX(u),z=positions.getZ(u),xx=positions.getX(v),zz=positions.getZ(v);
   if([x,z,xx,zz].every(Number.isFinite)&&edgeDune(x,z,xx,zz)){omittedSpans++;continue;}
  }
  for(let j=0;j<6;j++)keep.push(indices[k+j]);
 }
 return omittedSpans?{indices:new Uint32Array(keep),omittedSpans}:unchanged;
}
