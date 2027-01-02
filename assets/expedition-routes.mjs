import {smoothRoutePolyline,routePolylineLength} from './world-route-geometry.js?v=37';

// Authored fictional routes, metres relative to the existing shared junction.
// Keep the profile and physical ribbon equal in length through every bend.
const plans=[
 ['coral-passage','Coral Passage','coast-start','flat','Glazen zeetunnel met haaien, schildpadden en scholen rifvissen.',
 [[0,0],[13,-4],[35,-1],[90,30],[350,340],[690,510],[1120,920],[1580,1040],[2010,1500],[2070,2020],[1840,2600],[1950,3080],[1660,3530],[1260,3590],[950,3420],[480,3490],[60,3180],[-250,2590],[-180,2110],[-490,1550],[-380,1110],[-520,640],[-178,310],[-25,135],[-8,60],[-13,26],[-10,9],[0,0]],
 [[0,0],[55,0],[435,12],[820,0],[1440,-20],[1830,-10],[2470,-30],[3010,-14],[3540,-29],[4160,-10],[4760,-30],[5300,-13],[5850,-30],[6470,-11],[7020,-29],[7550,-14],[8020,-28],[8400,-20],[9100,0],[9510,12],[9945,0],[10000,0]],
 [100,410,.067,.066,133,685]],
 ['emerald-canopy','Emerald Canopy','coast-start','hills','Tropisch bospad met palmen, apen, slangen en een leeuw. De groene randen zijn berijdbaar.',
 [[0,0],[-3,-8],[-12,-12],[-28,-15],[-52,-23],[-110,-39],[-570,-185],[-1100,-390],[-1650,-510],[-2090,-970],[-2190,-1490],[-2600,-1930],[-2740,-2480],[-3080,-2670],[-3530,-2480],[-3650,-1940],[-3930,-1600],[-3860,-1010],[-3400,-600],[-2930,-590],[-2420,-320],[-1860,-280],[-1260,-130],[-670,45],[-190,7],[-58,-5],[-30,0],[-13,11],[-5,9],[0,0]],
 [[0,0],[60,0],[1530,57],[2560,28],[4060,86],[5430,35],[6940,94],[7960,56],[8480,58],[9220,28],[9940,0],[10000,0]],
 [100,410,.019,.058,79,238]],
 ['fjord-frost','Fjord Frost','hill-summit','mountain','Noorse winterlus met haarspelden, bevroren meren, rotswanden en een korte klim tot 8%.',
 [[0,0],[30,-65],[230,-440],[610,-810],[490,-1110],[540,-1260],[1050,-1190],[1140,-1300],[660,-1510],[770,-1650],[1440,-1520],[1560,-1650],[1120,-1920],[1250,-2170],[1800,-2390],[2120,-2260],[2300,-1860],[2650,-1580],[2620,-1150],[2220,-810],[2090,-510],[1560,-340],[1160,-530],[745,-415],[415,-160],[220,70],[-30,65],[0,0]],
 [[0,415],[55,415],[1350,429],[2180,417],[2630,430],[3090,459],[3450,483],[3860,491],[4780,461],[5420,468],[6370,444],[7070,454],[7970,433],[8830,444],[9500,421],[9945,415],[10000,415]],
 [555,105,.073,.029,705,17]]
];
// Each expedition joins the world through its own short, curved access road.
const access={
 'coral-passage':{base:'coast-start',fork:'coral-passage-fork',link:'coral-passage-access',offset:[135,260],bearing:54,baseMap:[100,410],scale:13.2,height:0,name:'Coral Passage access'},
 'emerald-canopy':{base:'coast-start',fork:'emerald-canopy-fork',link:'emerald-canopy-access',offset:[-320,-40],bearing:-169,baseMap:[100,410],scale:13.2,height:0,name:'Emerald Canopy access'},
 'fjord-frost':{base:'hill-summit',fork:'fjord-frost-fork',link:'fjord-frost-access',offset:[320,-200],bearing:-32,baseMap:[555,105],scale:29.04,height:415,name:'Fjord Frost access'}
};
export const expeditionNodes=Object.values(access).map(a=>({
 id:a.fork,name:a.name,kind:'junction',x:a.baseMap[0]+a.offset[0]/a.scale,
 y:a.baseMap[1]+a.offset[1]/a.scale,elevationMeters:a.height,
 worldOffsetFrom:a.base,worldOffset:a.offset
}));
function accessRoad(a){
 const d=Math.hypot(...a.offset),r=a.bearing*Math.PI/180;
 const end=[Math.cos(r),Math.sin(r)],start=[a.offset[0]/d,a.offset[1]/d];
 const p0=[0,0],p1=start.map(v=>v*d*.34),p3=a.offset;
 const p2=p3.map((v,i)=>v-end[i]*d*.34);
 const count=Math.ceil(d/3);
 const pts=Array.from({length:count+1},(_,i)=>{
  const t=i/count,k=1-t;
  return [0,1].map(j=>k**3*p0[j]+3*k*k*t*p1[j]+3*k*t*t*p2[j]+t**3*p3[j]);
 });
 const physicalLength=routePolylineLength(pts),length=a.link==='fjord-frost-access'?377.3592455116584:physicalLength;
 if(Math.abs(length-physicalLength)>1e-6)throw Error('Fjord access rotation changed source length');
 return {id:a.link,name:a.name,kind:'connector',from:a.base,to:a.fork,
  lengthMeters:length,profileBaseMeters:a.height,elevationProfile:[[0,a.height],[length,a.height]],
  geometryNativeExact:true,expeditionAccess:true,startApproach:false,geometryPoints:pts,
  mapPoints:pts.filter((_,i)=>i===0||i===pts.length-1||i%20===0).map(([x,z])=>[a.baseMap[0]+x/a.scale,a.baseMap[1]+z/a.scale]),
  landscape:'World Map · '+a.name};
}
export const expeditionAccessRoads=Object.values(access).map(accessRoad);
export const expeditionJunctions=[...new Set(Object.values(access).map(a=>a.base)),...Object.values(access).map(a=>a.fork)]
 .map(id=>({id,name:Object.values(access).find(a=>a.fork===id)?.name??(id==='coast-start'?'Coast start split':'Greenfell summit'),nativeDynamicJunction:true,expeditionAccess:true}));
// Rigidly reorient the authored Fjord loop, not its grade or curvature. Both
// native-verified false crossings with Greenfell are thereby removed.
const fjordRotation=-50*Math.PI/180;
const fjordRotate=([x,z])=>[x*Math.cos(fjordRotation)-z*Math.sin(fjordRotation),x*Math.sin(fjordRotation)+z*Math.cos(fjordRotation)];
export const expeditionSegments=plans.map(([id,name,base,category,landscape,controls,elevationProfile,[x,z,sx,sz,lx,lz]])=>{
 const a=access[id],dx=a.offset[0]/a.scale,dz=a.offset[1]/a.scale;
 // Align the two ends of each closed line over a useful distance. This keeps
 // the fork on a gradual bend even when approached from the reverse direction.
 if(id==='coral-passage')controls=[
  [0,0],[30,-17],[65,-28],[100,-10],...controls.slice(4,-6),
  [-178,310],[-90,205],[-50,120],[-45,65],[-30,20],[0,0]
 ];
 if(id==='emerald-canopy')controls=[
  [0,0],[4,-30],[-5,-65],[-28,-95],[-65,-115],[-110,-130],
  ...controls.slice(6,-6),[-190,7],[-110,18],[-55,36],[-20,45],[-4,30],[0,0]
 ];
 const curve=smoothRoutePolyline(controls,{closed:true,maxPointSpacingMeters:.8});
 const line=curve.filter(([x,z],i)=>i%3===0||Math.hypot(x,z)<130||id==='fjord-frost'&&z< -1000);
 const scale=10000/routePolylineLength(line);
 const rotate=id==='fjord-frost'?fjordRotate:p=>p,icon=rotate([(lx-x)/sx,(lz-z)/sz]);
 return {id,name,kind:'connector',from:a.fork,to:a.fork,lengthMeters:10000,landscape,elevationProfile,
  profileBaseMeters:elevationProfile[0][1],startApproach:false,geometryNativeExact:true,expedition:true,unpaved:id==='emerald-canopy',
  geometryPoints:line.map(p=>rotate(p).map(v=>v*scale)),mapPoints:controls.map(p=>{const [a,b]=rotate(p);return [x+dx+a*sx,z+dz+b*sz];}),
  mapLabel:{x:id==='fjord-frost'?x+dx+icon[0]*sx:lx+dx,y:id==='fjord-frost'?z+dz+icon[1]*sz:lz+dz,text:name}};
});
const names=Object.fromEntries(plans.map(([id,name])=>[id,name]));
const via=id=>[access[id].link,id,'-'+access[id].link];
export const expeditionCircuits=plans.flatMap(([id,name,start,category,description])=>{
 const a=access[id],north=id==='fjord-frost';
 const loop={id,name,start:a.fork,category,description,edges:[id]};
 const link={id:id+'-link',name:(north?'Greenfell':'West Coast')+' + '+name,category:'combined',
  start:north?'hill-gate':'coast-start',description:(north?'Via Greenfell. ':'Via de kustweg. ')+description,
  edges:north?['greenfell-climb',...via(id),'greenfell-descent']:[...via(id),'coast-west','bay-to-coast-start']};
 return [loop,link];
});
const coastBases=[
 ['windy','Windkloof',['windy-canyon','bay-to-coast-start']],
 ['sahara','Sahara Dunes',['sahara-dunes']],
 ['coast-greenfell','Kust & Greenfell',['coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']],
 ['windy-greenfell','Windkloof & Greenfell',['windy-canyon','bay-to-coast-start','coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']]
];
for(const id of ['coral-passage','emerald-canopy']){
 for(const [key,name,edges] of coastBases){
  expeditionCircuits.push({id:id+'-'+key,name:names[id]+' & '+name,category:'combined',start:'coast-start',
   description:'Volledige lussen via de vrije aansluiting op de wereldkaart.',edges:[...via(id),...edges]});
 }
}
for(const [a,b] of [['coral-passage','emerald-canopy'],['coral-passage','fjord-frost'],['emerald-canopy','fjord-frost']]){
 const edges=b==='fjord-frost'
  ?[...via(a),'coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb',...via(b),'greenfell-descent','hill-to-bay','bay-to-coast-start']
  :[...via(a),...via(b),'coast-west','bay-to-coast-start'];
 expeditionCircuits.push({id:a+'-'+b,name:names[a]+' & '+names[b],category:'combined',start:'coast-start',
  description:'Beide expeditielussen met de verbindingswegen.',edges});
}

// Connect the Norwegian loop to the same established mountain and coast tours.
const fjord='fjord-frost';
for(const [id,name,edges] of coastBases.filter(([, ,edges])=>edges.includes('greenfell-climb'))){
 const withFjord=edges.flatMap(e=>e==='greenfell-climb'?[e,...via(fjord)]:[e]);
 expeditionCircuits.push({id:fjord+'-'+id,name:names[fjord]+' & '+name,category:'combined',start:'coast-start',
  description:'Via Greenfell naar de Noorse winterlus en terug.',edges:withFjord});
}
const valley=['greenfell-climb',...via(fjord),'greenfell-valley-link','valley-link-to-a',
 'alpine-valley-native-a-b','alpine-valley-native-b-a','alpine-valley-native-a-b','valley-b-to-link','-greenfell-valley-link','greenfell-descent'];
expeditionCircuits.push({id:fjord+'-alpine-valley',name:'Fjord Frost & Alpine Valley',category:'combined',start:'hill-gate',
 description:'Via Greenfell naar de winterlus en Alpine Valley.',edges:valley});
expeditionCircuits.push({id:fjord+'-leckhampton',name:'Fjord Frost & Leckhampton',category:'combined',start:'hill-gate',
 description:'Via Greenfell en Alpine Valley naar Leckhampton.',edges:[
  ...valley.slice(0,6),'alpine-valley-native-a-b','alpine-valley-native-b-a','alpine-valley-native-a-b',
  'valley-north-leck-link','leckhampton-native-a-b','leckhampton-native-b-a','leckhampton-native-a-b',
  'leck-south-valley-link','-valley-link-to-a','-greenfell-valley-link','greenfell-descent'
 ]});

const pineTrip=['coast-west','coast-east','east-bay-to-pine-trailhead','pine-hollow-mtb','-east-bay-to-pine-trailhead','-coast-east','bay-to-coast-start'];
const stelvioTrip=['coast-west','coast-to-track','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','bay-to-coast-start'];
for(const id of ['coral-passage','emerald-canopy']){
 for(const [suffix,label,trip] of [['pine','Pine Hollow MTB',pineTrip],['stelvio','Stelvio',stelvioTrip]]){
  expeditionCircuits.push({id:id+'-'+suffix,name:names[id]+' & '+label,category:'combined',start:'coast-start',
   description:'Volledige expeditielus met een aansluiting op '+label+'.',edges:[...via(id),...trip]});
 }
}
for(const [suffix,label,entry] of [['sahara','Sahara Dunes','sahara-dunes'],['windy','Windkloof','windy-canyon']]){
 const towardBay=entry==='sahara-dunes'?[entry,'coast-west']:[entry];
 expeditionCircuits.push({id:fjord+'-'+suffix,name:names[fjord]+' & '+label,category:'combined',start:'coast-start',
  description:'Via de baai en Greenfell naar de Noorse winterlus.',edges:[...towardBay,'-hill-to-bay','greenfell-climb',...via(fjord),'greenfell-descent','hill-to-bay','bay-to-coast-start']});
}
expeditionCircuits.push({id:fjord+'-pine',name:'Fjord Frost & Pine Hollow MTB',category:'combined',start:'hill-gate',
 description:'Greenfell en Pine Hollow met de Noorse winterlus.',edges:['greenfell-climb',...via(fjord),'greenfell-descent','-pine-trailhead-to-hill','pine-hollow-mtb','pine-trailhead-to-hill']});
expeditionCircuits.push({id:fjord+'-stelvio',name:'Fjord Frost & Stelvio',category:'combined',start:'hill-gate',
 description:'Van Greenfell via de verbindingsweg naar de Stelvio.',edges:['greenfell-climb',...via(fjord),'greenfell-descent',
 '-stelvio-gate-to-hill','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-gate-to-hill']});
