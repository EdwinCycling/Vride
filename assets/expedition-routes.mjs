import {smoothRoutePolyline,routePolylineLength} from './world-route-geometry.js?v=23';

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
export const expeditionSegments=plans.map(([id,name,from,category,landscape,controls,elevationProfile,[x,z,sx,sz,lx,lz]])=>{
 // Retain sub-metre samples through the tightest bends only.
 const curve=smoothRoutePolyline(controls,{closed:true,maxPointSpacingMeters:.8});
 const line=curve.filter(([x,z],i)=>i%3===0||Math.hypot(x,z)<130||id==='fjord-frost'&&z< -1000);
 const scale=10000/routePolylineLength(line);
 return {id,name,kind:'connector',from,to:from,lengthMeters:10000,landscape,elevationProfile,
  profileBaseMeters:elevationProfile[0][1],startApproach:false,geometryNativeExact:true,expedition:true,unpaved:id==='emerald-canopy',
  geometryPoints:line.map(([a,b])=>[a*scale,b*scale]),mapPoints:controls.map(([a,b])=>[x+a*sx,z+b*sz]),
  mapLabel:{x:lx,y:lz,text:name}};
});
export const expeditionCircuits=plans.flatMap(([id,name,start,category,description])=>{
 const north=id==='fjord-frost';
 return [{id,name,start,category,description,edges:[id]},
  {id:id+'-link',name:(north?'Greenfell':'West Coast')+' + '+name,category:'combined',
   start:north?'hill-gate':'coast-start',description:(north?'Via Greenfell. ':'Via de kustweg. ')+description,
   edges:north?['greenfell-climb',id,'greenfell-descent']:['coast-west','bay-to-coast-start',id]}];
});
