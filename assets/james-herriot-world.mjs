import {smoothRoutePolyline,routePolylineLength} from './world-route-geometry.js';
import {herriotRelief,HERRIOT_OFFSET_X} from './james-herriot-terrain.mjs';
import {SCENIC_LOOP_GRAPH} from './scenic-loop-world.mjs?v=9';
import {shapeDarrowbyJunction} from './james-herriot-darrowby-junction.mjs';

// Virtual, authored network. Place names identify landscape inspiration.
// Coordinates and heights are not a surveyed representation of Yorkshire.
const locations=[
 ['darrowby','Darrowby',-13200,-13200],
 ['reeth','Reeth',-14700,-13200],
 ['muker','Muker',-15500,-14000],
 ['buttertubs','Buttertubs summit',-14950,-14700],
 ['hawes','Hawes',-14500,-15700],
 ['askrigg','Askrigg',-13800,-14950],
 ['tan-hill','Tan Hill',-15700,-15000],
 ['buckden','Buckden',-12400,-14500],
 ['fleet-moss','Fleet Moss',-13600,-15850],
 ['park-rash','Park Rash',-12900,-14050]
];
const atlas=([x,z])=>[15+(x-HERRIOT_OFFSET_X+16200)/55,12+(z+16400)/55];
const nodeId=id=>'herriot-'+id;
export const HERRIOT_NODES=Object.freeze(locations.map(([id,name,x,z])=>{
 const [ax,ay]=atlas([x,z]);return {id:nodeId(id),name,kind:id==='darrowby'?'start':'junction',
  x:ax,y:ay,worldPosition:[x+HERRIOT_OFFSET_X,z],elevationMeters:herriotRelief(x+HERRIOT_OFFSET_X,z)};
}));
const specs=[
 ['dales-road','Darrowby – Reeth','darrowby','reeth',[[-13500,-13110],[-13850,-13080],[-14200,-13260],[-14500,-13210]]],
 ['swaledale','Swaledale – Muker','reeth','muker',[[-14920,-13300],[-15010,-13500],[-15260,-13630],[-15350,-13860]]],
 // The high summit needs a longer contour traverse. Keep the two existing
 // nodes and their true elevation difference rather than scaling resistance.
 ['buttertubs-north','Buttertubs north','muker','buttertubs',[[-15251,-14078],[-15189,-14054],[-14951,-14123],[-14908,-14304],[-14609,-14585],[-14483,-14660],[-14345,-14689],[-14353,-14973],[-14818,-14978],[-14770,-14739],[-14990,-14621],[-15029,-14723],[-14994,-14741]]],
 ['buttertubs-south','Buttertubs south','buttertubs','hawes',[[-14900,-14900],[-15000,-15100],[-14800,-15300],[-14600,-15450]]],
 ['wensleydale','Wensleydale – Askrigg','hawes','askrigg',[[-14250,-15650],[-14100,-15480],[-13900,-15400],[-13780,-15180]]],
 ['askrigg-road','Askrigg – Darrowby','askrigg','darrowby',[[-13620,-14700],[-13680,-14400],[-13450,-14150],[-13380,-13850],[-13420,-13550]]],
 ['tan-hill-road','Tan Hill road','muker','tan-hill',[[-15620,-14150],[-15800,-14300],[-15720,-14500],[-15820,-14700]]],
 ['moor-return','Moorland road','tan-hill','reeth',[[-15900,-15200],[-16000,-14900],[-15950,-14400],[-15900,-13950],[-15700,-13550],[-15350,-13200],[-15000,-13100]]],
 // The longer northern contour follows the actual relief; both summit and
 // valley junctions retain their original world positions and elevations.
 ['fleet-moss-road','Fleet Moss road','hawes','fleet-moss',[[-14424,-15816],[-13946,-16079],[-13896,-15826],[-13842,-15449],[-13807,-15395],[-13778,-15373],[-13635,-15462],[-13637,-15510],[-13725,-15712],[-13657,-15823]]],
 ['upper-dale','Upper dale road','fleet-moss','buckden',[[-13350,-16000],[-13050,-15850],[-12800,-15500],[-12750,-15150],[-12520,-14800]]],
 // The longer east/north contour approach keeps both existing junctions and
 // replaces the sustained 18% ramp with a physically graded rideable climb.
 ['park-rash-road','Park Rash','buckden','park-rash',[[-12264,-14375],[-12359,-14105],[-12237,-13967],[-12802,-13742],[-12815,-14019]]],
 ['market-road','Market road','park-rash','darrowby',[[-13000,-13800],[-13120,-13620],[-13080,-13420]]]
];
// Full paved widths in metres. The moor lanes are unsealed limestone;
// all other lanes retain their asphalt contact and trainer resistance.
const roadDesign=Object.freeze({
 'dales-road':[6.5,'weathered-asphalt'],swaledale:[2.75,'weathered-asphalt'],
 'buttertubs-north':[5.2,'weathered-asphalt'],'buttertubs-south':[5.4,'weathered-asphalt'],
 wensleydale:[4.6,'weathered-asphalt'],'askrigg-road':[5.4,'weathered-asphalt'],
 'tan-hill-road':[4.6,'weathered-asphalt'],'moor-return':[4.2,'limestone-gravel'],
 'fleet-moss-road':[4.8,'weathered-asphalt'],'upper-dale':[5.6,'weathered-asphalt'],
 'park-rash-road':[4.6,'weathered-asphalt'],'market-road':[5.5,'weathered-asphalt']
});
// Fit a rideable vertical alignment to the relief while holding both junctions.
// The terrain roadbed uses this same profile for the cut/fill at the road.
function fitGrade(profile,limit){
 const result=profile.map(p=>[...p]),last=result.length-1;
 const start=result[0][1],end=result[last][1];
 const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
 if(Math.abs(end-start)>limit*result[last][0])throw Error('Herriot endpoints exceed grade limit');
 for(let pass=0;pass<3;pass++){
  for(let i=1;i<last;i++){
   const [m,y]=result[i],prev=result[i-1],remaining=result[last][0]-m;
   const reach=limit*(m-prev[0]);
   result[i][1]=clip(y,Math.max(prev[1]-reach,end-limit*remaining),Math.min(prev[1]+reach,end+limit*remaining));
  }
  for(let i=last-1;i>0;i--){
   const next=result[i+1],reach=limit*(next[0]-result[i][0]);
   result[i][1]=clip(result[i][1],next[1]-reach,next[1]+reach);
  }
  if(pass<2){
   const old=result.map(p=>p[1]);
   for(let i=1;i<last;i++)result[i][1]=(old[i-1]+2*old[i]+old[i+1])/4;
  }
 }
 return result;
}
// A symmetric vertical fit avoids putting the entire cut/fill error on one
// side of a steep crest. The feasible envelope holds both junction elevations
// exactly while minimizing the maximum departure from the actual source relief.
function fitContourGrade(curve,stations,limit,{startHeight,endHeight,sampleSpacing=30,smoothingPasses=2}={}){
 const L=stations.at(-1),N=Math.ceil(L/sampleSpacing),p=[];let j=1;
 for(let i=0;i<=N;i++){
  const m=L*i/N;while(j<stations.length-1&&stations[j]<m)j++;
  const t=(m-stations[j-1])/(stations[j]-stations[j-1]),a=curve[j-1],b=curve[j];
  p.push([m,herriotRelief(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]))]);
 }
 if(Number.isFinite(startHeight))p[0][1]=startHeight;
 if(Number.isFinite(endHeight))p.at(-1)[1]=endHeight;
 if(Math.abs(p.at(-1)[1]-p[0][1])>limit*L)throw Error('Herriot endpoints exceed contour grade limit');
 let tolerance=0;
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){
  let excess=Math.abs(p[j][1]-p[i][1])-limit*(p[j][0]-p[i][0]);
  if(i&&j!==p.length-1)excess/=2;
  tolerance=Math.max(tolerance,excess);
 }
 const fit=p.map(([m])=>{
  let lo=-Infinity,hi=Infinity;
  for(let j=0;j<p.length;j++){
   const delta=(j===0||j===p.length-1)?0:tolerance+.02,reach=limit*Math.abs(m-p[j][0]);
   lo=Math.max(lo,p[j][1]-delta-reach);hi=Math.min(hi,p[j][1]+delta+reach);
  }
  return [m,(lo+hi)/2];
 });
 // The uniformly spaced knots make this low-pass filter grade preserving.
 for(let pass=0;pass<smoothingPasses;pass++){
  const y=fit.map(p=>p[1]);for(let i=1;i<fit.length-1;i++)fit[i][1]=(y[i-1]+2*y[i]+y[i+1])/4;
 }
 return fit;
}

// The western Moorland corridor reaches the regional blend boundary. Preserve
// its exact source geometry and profile; only replace the eastern approach.
const MOOR_EAST_CONTROLS=[[-15670,-13508],[-15667,-13407],[-15406,-13435],[-15379,-13464],[-15122,-13483],[-15088,-13454],[-15014,-13044],[-14699,-12900],[-14630,-13101]];
function shapeMoorEasternReturn(curve,stations,profile,end){
 const seam=stations.findIndex(m=>m>=2000),station=stations[seam],k=profile.findIndex(p=>Math.abs(p[0]-station)<1e-8);
 if(k<0||Math.abs(station-2002.9824486420064)>1e-6)throw Error('Moorland source seam changed');
 const controls=[curve[seam],...MOOR_EAST_CONTROLS.map(([x,z])=>[x+HERRIOT_OFFSET_X,z]),end],suffix=smoothRoutePolyline(controls,{maxPointSpacingMeters:3}),ss=[0];
 for(let i=1;i<suffix.length;i++)ss.push(ss.at(-1)+Math.hypot(suffix[i][0]-suffix[i-1][0],suffix[i][1]-suffix[i-1][1]));
 // Keep the following old height knot too: the Hermite tangent at the splice
 // then stays byte-identical over the entire preceding vertical profile.
 const hold=profile[k+1][0]-station,j=ss.findIndex(m=>m>=hold),t=(hold-ss[j-1])/(ss[j]-ss[j-1]);
 const start=[0,1].map(i=>suffix[j-1][i]+t*(suffix[j][i]-suffix[j-1][i]));
 const fit=fitContourGrade([start,...suffix.slice(j)],[0,...ss.slice(j).map(m=>m-hold)],.093,{startHeight:profile[k+1][1]});
 return {points:[...curve.slice(0,seam+1),...suffix.slice(1)],lengthMeters:station+ss.at(-1),profile:[...profile.slice(0,k+2),...fit.slice(1).map(([m,y])=>[station+hold+m,y])],mapControls:controls};
}

// Keep the Reeth farm, beck crossing and all canonical flock search stations
// on their existing physical axis. The mild middle vertical alignment keeps
// the existing bridge approach Hermite knots; only beyond the flock corridor
// does the lane follow a longer contour into Muker.
const SWALE_CONTOUR_CONTROLS=[[-15330,-13825],[-15364,-13837],[-15424,-13785],[-15435,-13726],[-15489,-13562],[-15655,-13672],[-15629,-13824],[-15547,-13971]];
function shapeSwaledaleContour(curve,stations,sourceProfile,end){
 const profile=sourceProfile.map(p=>[...p]),seam=stations.findIndex(m=>m>=915),station=stations[seam],k=profile.findIndex(p=>Math.abs(p[0]-station)<1e-8);
 if(k<0||Math.abs(station-916.7077393472149)>1e-6)throw Error('Swaledale source seam changed');
 const first=profile.find(p=>p[0]>=249),last=profile.find(p=>p[0]>=584);
 for(const p of profile)if(p[0]>first[0]&&p[0]<last[0])p[1]=first[1]+(last[1]-first[1])*(p[0]-first[0])/(last[0]-first[0]);
 // The crossing uses knots through 752m: do not touch any of these. Follow
 // the natural relief after that protected prefix, including flock terrain.
 for(let i=0;i<=k;i++)if(profile[i][0]>752.6033352363712+.01){const j=stations.findIndex(m=>Math.abs(m-profile[i][0])<1e-8);profile[i][1]=herriotRelief(...curve[j]);}
 const controls=[curve[seam],...SWALE_CONTOUR_CONTROLS.map(([x,z])=>[x+HERRIOT_OFFSET_X,z]),end],suffix=smoothRoutePolyline(controls,{maxPointSpacingMeters:3}),ss=[0];
 for(let i=1;i<suffix.length;i++)ss.push(ss.at(-1)+Math.hypot(suffix[i][0]-suffix[i-1][0],suffix[i][1]-suffix[i-1][1]));
 const fit=fitContourGrade(suffix,ss,.093,{startHeight:profile[k][1]});
 return {points:[...curve.slice(0,seam+1),...suffix.slice(1)],lengthMeters:station+ss.at(-1),profile:[...profile.slice(0,k+1),...fit.slice(1).map(([m,y])=>[station+m,y])],mapControls:controls,mapPrefixCount:4};
}
// Preserve the Hawes farm, barn and beck crossing on the existing axis and
// fit a longer relief-following approach to Askrigg after the crossing.
const WENSLEY_CONTOUR_CONTROLS=[[-14059,-15451],[-14075,-15289],[-14074,-15101],[-14064,-14989],[-13999,-14870],[-13906,-14865],[-13896,-14941],[-13943,-15044],[-13843,-15177],[-13700,-15165],[-13647,-15088],[-13796,-14980]];
function shapeWensleydaleContour(curve,stations,sourceProfile,end){
 const profile=sourceProfile.map(p=>[...p]);
 // Keep both fixed owner approaches; adjust two intermediate knots to
 // interrupt the old sustained descent without changing either owner.
 if(Math.abs(profile[7][0]-288.5)>.1||Math.abs(profile[8][0]-330.4)>.1)throw Error('Wensleydale owner approach knots changed');
 profile[7][1]+=1.4;profile[8][1]+=.9;
 const k=profile.findIndex(p=>p[0]>=493),station=profile[k][0],seam=stations.findIndex(m=>Math.abs(m-station)<1e-8);
 if(seam<0||Math.abs(station-493.8)>.2)throw Error('Wensleydale source seam changed');
 const controls=[curve[seam],...WENSLEY_CONTOUR_CONTROLS.map(([x,z])=>[x+HERRIOT_OFFSET_X,z]),end],suffix=smoothRoutePolyline(controls,{maxPointSpacingMeters:3}),ss=[0];
 for(let i=1;i<suffix.length;i++)ss.push(ss.at(-1)+Math.hypot(suffix[i][0]-suffix[i-1][0],suffix[i][1]-suffix[i-1][1]));
 const fit=fitContourGrade(suffix,ss,.093,{startHeight:profile[k][1]});
 return {points:[...curve.slice(0,seam+1),...suffix.slice(1)],lengthMeters:station+ss.at(-1),profile:[...profile.slice(0,k+1),...fit.slice(1).map(([m,y])=>[station+m,y])],mapControls:controls,mapPrefixCount:3};
}
// Preserve the Askrigg hamlet and the exact shaped Darrowby junction arm.
// A real relief-following middle corridor avoids the old very deep valley.
const ASKRIGG_CONTOUR_CONTROLS=[[-13640,-14750],[-13675,-14653],[-13599,-14605],[-13527,-14636],[-13500,-14644],[-13312,-14637],[-13125,-14762],[-13080,-14693],[-13212,-14296],[-13164,-14045],[-13164,-14001],[-13235,-13795],[-13305,-13535],[-13375,-13445]];
function shapeAskriggContour(original){
 const {points:curve,profile}=original,stations=[0];for(let i=1;i<curve.length;i++)stations.push(stations.at(-1)+Math.hypot(curve[i][0]-curve[i-1][0],curve[i][1]-curve[i-1][1]));
 const a=5,b=42,start=profile[a][0],end=profile[b][0],first=stations.findIndex(m=>Math.abs(m-start)<1e-8),last=stations.findIndex(m=>Math.abs(m-end)<1e-8);
 if(first<0||last<0||Math.abs(start-208.49074378016465)>1e-6||Math.abs(end-1755.2397904008476)>1e-6)throw Error('Askrigg protected junction seam changed');
 const controls=[curve[first],...ASKRIGG_CONTOUR_CONTROLS.map(([x,z])=>[x+HERRIOT_OFFSET_X,z]),curve[last]],middle=smoothRoutePolyline(controls,{maxPointSpacingMeters:3}),ss=[0];
 for(let i=1;i<middle.length;i++)ss.push(ss.at(-1)+Math.hypot(middle[i][0]-middle[i-1][0],middle[i][1]-middle[i-1][1]));
 const fit=fitContourGrade(middle,ss,.093,{startHeight:profile[a][1],endHeight:profile[b][1]}),shift=start+ss.at(-1)-end;
 return {points:[...curve.slice(0,first+1),...middle.slice(1),...curve.slice(last+1)],lengthMeters:original.lengthMeters+shift,profile:[...profile.slice(0,a+1),...fit.slice(1,-1).map(([m,y])=>[start+m,y]),...profile.slice(b).map(([m,y])=>[m+shift,y])],mapControls:[curve[0],...controls,curve.at(-1)],mapPrefixCount:0};
}
// The descent is longer, following actual authored relief. Preserve the summit
// approach and all lower Buttertubs community geometry/road heights unchanged.
const BUTTERTUBS_SOUTH_CONTOUR=[[-14924,-14780],[-14904,-14786],[-14866,-14767],[-14850,-14770],[-14840,-14789],[-14874,-14843],[-14910,-14846],[-14943,-14852],[-14977,-14856],[-15018,-14826],[-15057,-14801],[-15080,-14812],[-15082,-14831],[-15000,-14891],[-14976,-14907],[-14918,-14904],[-14902,-14915],[-14899,-14939],[-14912,-14961],[-14964,-14966],[-15000,-14968],[-15056,-14911],[-15092,-14907],[-15109,-14930],[-15089,-14972],[-15069,-14984],[-15037,-15046],[-15007,-15053],[-14883,-15081],[-14879,-15117],[-14889,-15160],[-14902,-15200],[-14896,-15225]];
function shapeButtertubsSouthContour(curve,stations,profile){
 const a=1,b=15,start=profile[a][0],finish=profile[b][0],first=stations.findIndex(m=>Math.abs(m-start)<1e-8),last=stations.findIndex(m=>Math.abs(m-finish)<1e-8);
 if(first<0||last<0||Math.abs(start-42.59598118895926)>1e-6||Math.abs(finish-624.2283227795668)>1e-6)throw Error('South Buttertubs protected seams changed');
 const controls=[curve[first],...BUTTERTUBS_SOUTH_CONTOUR.map(([x,z])=>[x+HERRIOT_OFFSET_X,z]),curve[last]],middle=smoothRoutePolyline(controls,{maxPointSpacingMeters:3}),ss=[0];
 for(let i=1;i<middle.length;i++)ss.push(ss.at(-1)+Math.hypot(middle[i][0]-middle[i-1][0],middle[i][1]-middle[i-1][1]));
 // Keep the preceding height knot at its exact old distance to the lower seam,
 // preserving the old Hermite derivative and complete lower village road profile.
 const L=ss.at(-1),hold=L-(finish-profile[b-1][0]),j=ss.findIndex(m=>m>=hold),t=(hold-ss[j-1])/(ss[j]-ss[j-1]),q=[0,1].map(i=>middle[j-1][i]+t*(middle[j][i]-middle[j-1][i]));
 const fit=fitContourGrade([...middle.slice(0,j),q],[...ss.slice(0,j),hold],.093,{startHeight:profile[a][1],endHeight:profile[b-1][1],sampleSpacing:5,smoothingPasses:3}),shift=start+L-finish;
 // Ease the new approach into the original tiny crest before the held lower
 // valley profile. Preserve its exact station/height, without a sudden slope
 // reversal between two close new knots and the old forty-metre knot.
 const ease=22,fade=80,crest=fit.at(-1),at=crest[0]-ease,n=fit.findIndex(p=>p[0]>=at),ratio=(at-fit[n-1][0])/(fit[n][0]-fit[n-1][0]),old=fit[n-1][1]+ratio*(fit[n][1]-fit[n-1][1]),delta=crest[1]-.093*ease/2-old;
 for(const p of fit){const d=crest[0]-p[0];if(d<=ease)p[1]=crest[1]-.093*d*d/(2*ease);else if(d<fade){const u=(fade-d)/(fade-ease);p[1]+=delta*u*u*(3-2*u);}}
 return {points:[...curve.slice(0,first+1),...middle.slice(1),...curve.slice(last+1)],lengthMeters:stations.at(-1)+shift,profile:[...profile.slice(0,a+1),...fit.slice(1).map(([m,y])=>[start+m,y]),...profile.slice(b).map(([m,y])=>[m+shift,y])],mapControls:[curve[0],...controls,curve.at(-1)],mapPrefixCount:0};
}
function makeEdge(id,name,from,to,via,{access=false}={}){
 const a=from.worldPosition,b=to.worldPosition,controls=[a,...via,b];
 const curve=smoothRoutePolyline(controls,{maxPointSpacingMeters:3});
 const lengthMeters=routePolylineLength(curve),stations=[0];
 for(let i=1;i<curve.length;i++)stations.push(stations[i-1]+Math.hypot(curve[i][0]-curve[i-1][0],curve[i][1]-curve[i-1][1]));
 const heightAt=(p,t)=>access
   ? from.elevationMeters+(to.elevationMeters-from.elevationMeters)*(t*t*(3-2*t))+12*Math.sin(Math.PI*t)**2
   : herriotRelief(p[0],p[1]);
 const profile=[];
 for(let i=0;i<curve.length;i++){
  if(i && i<curve.length-1 && stations[i]-profile.at(-1)[0]<40)continue;
  const t=stations[i]/lengthMeters;
  profile.push([stations[i],i===0?from.elevationMeters:i===curve.length-1?to.elevationMeters:heightAt(curve[i],t)]);
 }
 const design=roadDesign[id];
 const elevationProfile=id==='buttertubs-north'?fitContourGrade(curve,stations,.098):id==='fleet-moss-road'?fitContourGrade(curve,stations,.093):fitGrade(profile,id==='park-rash-road'?.09:.15);
 const junction=id==='buttertubs-south'?shapeButtertubsSouthContour(curve,stations,elevationProfile):id==='moor-return'?shapeMoorEasternReturn(curve,stations,elevationProfile,b):id==='swaledale'?shapeSwaledaleContour(curve,stations,elevationProfile,b):id==='wensleydale'?shapeWensleydaleContour(curve,stations,elevationProfile,b):id==='askrigg-road'?shapeAskriggContour(shapeDarrowbyJunction('herriot-'+id,from.id,to.id,curve,elevationProfile)):shapeDarrowbyJunction('herriot-'+id,from.id,to.id,curve,elevationProfile);
 return {id:'herriot-'+id,name,kind:'gpx-route',from:from.id,to:to.id,lengthMeters:junction?.lengthMeters??lengthMeters,
  ...(design?{roadWidthMeters:design[0],roadFinish:design[1],
   surfaceKind:design[1]==='limestone-gravel'?'limestone-gravel':'asphalt'}:{}),
  landscape:'James Herriot Yorkshire Dales',source:'Authored virtual road; no surveyed GPX',
  profileBaseMeters:from.elevationMeters,elevationProfile:junction?.profile??elevationProfile,
  geometryPoints:(junction?.points??controls).map(([x,z])=>[x-a[0],z-a[1]]),geometryPointSpacingMeters:3,
  ...(junction?{geometryNativeExact:true}:{}),
  junctionFlowStart:false,junctionFlowEnd:false,mapPoints:(junction?.mapControls?[...controls.slice(0,junction.mapPrefixCount??5),...junction.mapControls]:controls).map(atlas),
  mapLabel:{x:atlas(curve[Math.floor(curve.length/2)])[0],y:atlas(curve[Math.floor(curve.length/2)])[1]-2,text:name}};
}
const byId=new Map(HERRIOT_NODES.map(n=>[n.id,n]));
const localEdges=specs.map(([id,name,from,to,via])=>makeEdge(id,name,byId.get(nodeId(from)),byId.get(nodeId(to)),via.map(([x,z])=>[x+HERRIOT_OFFSET_X,z])));
const snowridge=SCENIC_LOOP_GRAPH.nodes.find(n=>n.id==='scenicloop-snowridge-n2');
const access=makeEdge('access','Snowridge - Herriot Country',snowridge,byId.get('herriot-darrowby'),
 [[-13200,-13220],[-13650,-13110],[-14100,-13100],[-14600,-13160]],{access:true});
// The access meets the existing Snowridge west junction in the atlas.
access.mapPoints[0]=[snowridge.x,snowridge.y];
export const HERRIOT_EDGES=Object.freeze([...localEdges,access]);
// Lower historical owners retain their old physical station relative to Hawes.
export const BUTTERTUBS_SOUTH_STATION_SHIFT=HERRIOT_EDGES.find(e=>e.id==='herriot-buttertubs-south').lengthMeters-1245.066965469615;
export function addHerriotGraph(graph){
 graph.nodes.push(...HERRIOT_NODES);graph.segments.push(...HERRIOT_EDGES);
 graph.startSegments['herriot-darrowby']='herriot-dales-road';
 for(const node of HERRIOT_NODES){
  const edges=HERRIOT_EDGES.filter(e=>e.from===node.id||e.to===node.id);
  if(edges.length>2)graph.junctions.push({id:node.id,name:node.name,nativeDynamicJunction:true,branches:[],reverseBranches:[]});
 }
 const junction=graph.junctions.find(j=>j.id===snowridge.id);
 if(junction&&!junction.scenicDynamicJunction)for(const field of ['branches','reverseBranches']){
  junction[field]=[...(junction[field]||[]),{edge:access.id,side:'straight',label:'Herriot Country'}];
 }
 return graph;
}
