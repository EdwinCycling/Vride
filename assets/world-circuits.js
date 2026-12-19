import { createElevationProfileSampler } from './world-route-runtime.js?v=16';
import { WORLD_MAP_GRAPH } from './world-map-graph.js?v=38';

/** Closed, directed circuits on the shared Worldmap graph. A minus prefix rides an edge backwards. */
const NETWORK_ROADS=WORLD_MAP_GRAPH.segments.filter(segment=>!['trail','sand'].includes(segment.kind));
const NETWORK_NODE_HEIGHTS=new Map(WORLD_MAP_GRAPH.nodes.map(node=>[node.id,{sum:0,count:0,node}]));
for(const segment of WORLD_MAP_GRAPH.segments){const profile=segment.elevationProfile||[],from=Number(profile[0]?.[1]??segment.profileBaseMeters??0),to=Number(profile.at(-1)?.[1]??segment.profileBaseMeters??0);for(const [id,height] of [[segment.from,from],[segment.to,to]]){const entry=NETWORK_NODE_HEIGHTS.get(id);entry.sum+=height;entry.count++;}}
const networkHeight=id=>{const entry=NETWORK_NODE_HEIGHTS.get(id),explicit=Number(entry.node.elevationMeters);return Number.isFinite(explicit)?explicit:entry.sum/Math.max(1,entry.count);};
const networkAscent=NETWORK_ROADS.reduce((total,segment)=>{
 const profile=(segment.elevationProfile?.length?segment.elevationProfile:[[0,segment.profileBaseMeters||0],[segment.lengthMeters,segment.profileBaseMeters||0]]).map(point=>[...point]);
 if(profile[0][0]>0)profile.unshift([0,profile[0][1]]);if(profile.at(-1)[0]<segment.lengthMeters)profile.push([segment.lengthMeters,profile.at(-1)[1]]);
 const fromOffset=networkHeight(segment.from)-profile[0][1],toOffset=networkHeight(segment.to)-profile.at(-1)[1];
 const sampler=createElevationProfileSampler(profile.map(point=>[point[0],point[1]+fromOffset+(toOffset-fromOffset)*point[0]/segment.lengthMeters]));
 let ascent=0,previous=sampler(0);for(let distance=25;distance<segment.lengthMeters;distance+=25){const current=sampler(distance);ascent+=Math.max(0,current-previous);previous=current;}return total+ascent+Math.max(0,sampler(segment.lengthMeters)-previous);
},0);
export const WORLD_MAP_NETWORK_STATS = Object.freeze({
 distanceKm: NETWORK_ROADS.reduce((total,segment)=>total+segment.lengthMeters,0)/1000,
 roadSegments: NETWORK_ROADS.length,
 cumulativeAscentMeters: Math.round(networkAscent)
});
const TOTAL_MEDIUM_EDGES=['bay-to-coast-start','sahara-dunes','coast-west','coast-east','east-bay-to-pine-trailhead','pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-fork-to-track','track-loop','-alpine-fork-to-track','-coast-to-track'];
const TOTAL_BIG_EDGES=['tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','tuesday-flanders-to-border','tuesday-border-route','tuesday-border-close','-tuesday-flanders-to-border','tuesday-flanders-access'];
const TOTAL_ALL_EDGES=['leuven-city-route','leuven-city-close','leuven-to-tuesday-flanders','tuesday-flanders-access','tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','tuesday-flanders-to-border','tuesday-border-route','tuesday-border-close','tuesday-border-to-pienza','pienza-route','pienza-close','pienza-to-leuven'];
export const WORLD_CIRCUITS = [
 {id:'track-one',name:'Track · eigen tempo',category:'flat',start:'track-gate',description:'Eén kilometer per ronde op de atletiekbaan.',edges:['track-loop']},
 {id:'coast-short',name:'Korte kustronde',category:'flat',start:'coast-start',description:'Een snelle ronde langs de kust en terug naar de baai.',edges:['coast-west','bay-to-coast-start']},
 {id:'coast-long',name:'Kust & binnenland',category:'flat',start:'bay-junction',description:'Langs de kust en via het groene binnenland terug naar de baai.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','hill-to-bay']},
 {id:'windy-ride',name:'Windy Ride',category:'flat',start:'coast-start',description:'10 km windkloof met Bft 4–7 tegenwind; via de vallei terug naar de start.',edges:['windy-canyon','bay-to-coast-start']},
 {id:'coast-greenfell',name:'Kust & Greenfell',category:'big',start:'coast-start',description:'West- en oostkust, daarna via Greenfell terug naar de kuststart.',edges:['coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']},
 {id:'windy-greenfell',name:'Windkloof & Greenfell',category:'big',start:'coast-start',description:'De lange windkloof, oostkust en Greenfell in één ronde.',edges:['windy-canyon','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']},
 {id:'pine-mtb',name:'Pine Hollow MTB',category:'hills',start:'pine-trailhead',description:'15 km bos en technische bochten, volledig offroad.',edges:['pine-hollow-mtb']},
 {id:'sahara',name:'Sahara Dunes',category:'hills',start:'coast-start',description:'Onzichtbare route door zwaar zand, met korte duinen tot 15%.',edges:['sahara-dunes']},
 {id:'sahara-coast',name:'Sahara & kust',category:'hills',start:'coast-start',description:'Zwaar zand door de duinen, gevolgd door een rustige kustlus.',edges:['sahara-dunes','coast-west','bay-to-coast-start']},
 {id:'forest-mountains',name:'Bos & Greenfell',category:'big',start:'pine-trailhead',description:'Technische MTB, Greenfell en terug via de baai.',edges:['pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','coast-east','east-bay-to-pine-trailhead']},
 {id:'greenfell',name:'Greenfell ronde',category:'hills',start:'hill-gate',description:'Een middelgebergteklim met een eigen afdaling.',edges:['greenfell-climb','greenfell-descent']},
 {id:'bay-hills',name:'Baai & Greenfell',category:'hills',start:'bay-junction',description:'Langs de kust naar Greenfell en via de vallei terug.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay']},
 {id:'stelvio',name:'Stelvio ronde',category:'mountain',start:'stelvio-gate',description:'Beklim de Stelvio en volg de afdaling en de dalweg rond de berg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-two',name:'Stelvio × 2',category:'mountain',start:'stelvio-gate',description:'Twee volledige Stelvio-ronden via de afdaling en dalweg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-three',name:'Stelvio × 3',category:'mountain',start:'stelvio-gate',description:'Drie volledige Stelvio-ronden via de afdaling en dalweg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'all-climbs',name:'Alle bergen',category:'big',start:'stelvio-gate',description:'Over de Stelvio, via de dalweg naar Greenfell en terug.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','-hill-to-bay','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill']},
 {id:'stelvio-pienza-xl',name:'Stelvio & Toscane XL',category:'big',start:'stelvio-gate',description:'Twee Stelvio-klimmen en de Pienza-lus, verbonden via de alpinepoort.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-gpx-gateway','pienza-route','pienza-close','-alpine-junction-to-gpx-gateway','alpine-junction-to-stelvio-gate']},
 {id:'ultimate',name:'Total Medium',category:'big',start:'bay-junction',description:'Kust, Sahara, Pine Hollow MTB, Greenfell, Stelvio en de atletiekbaan: alle kerngebieden in één middellange wereldronde.',edges:TOTAL_MEDIUM_EDGES},
 {id:'leuven-city',name:'Leuven · Bochtenwerk & Korte Klimmen',category:'flat',start:'leuven-city-start',description:'15.4 km met veel bochten en korte klimmen, plus een duidelijk gemarkeerde synthetische sluiting van 0.1 km.',edges:['leuven-city-route','leuven-city-close']},
 {id:'tuesday-group-ride-flanders',name:'Vlaanderens Mooiste',category:'hills',start:'tuesday-flanders-start',description:'19.9 km geregistreerde GPX door Vlaanderen plus 1.8 km synthetische sluitingsweg.',edges:['tuesday-flanders-route','tuesday-flanders-close']},
 {id:'tuesday-group-ride-border',name:'Borderlands · Epische Grensrit',category:'mountain',start:'tuesday-border-start',description:'30.2 km geregistreerde GPX plus 3.6 km synthetische sluitingsweg.',edges:['tuesday-border-route','tuesday-border-close']},
 {id:'pienza',name:'Pienza · Toscaanse Heuvels',category:'mountain',start:'pienza-start',description:'Toscaanse GPX met een korte verbinding die het terugrijstuk overslaat en een sluitingsweg naar de start.',edges:['pienza-route','pienza-close']},
 {id:'pienza-reverse',name:'Pienza · Toscane in omgekeerde richting',category:'mountain',start:'pienza-start',description:'De Toscaanse lus andersom, met eigen beklimmingen en klimrecords.',edges:['-pienza-close','-pienza-route']},
 {id:'lowlands-duo',name:'Lowlands Duo · Leuven & Vlaanderen',category:'big',start:'leuven-city-start',description:'Rijd Leuven en Vlaanderen achter elkaar via de gezamenlijke landweg en de aparte toegangsweg.',edges:['leuven-city-route','leuven-city-close','leuven-to-tuesday-flanders','tuesday-flanders-access','tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','-leuven-to-tuesday-flanders']},
 {id:'borderlands-pienza-duo',name:'Borderlands & Toscane · Duo',category:'big',start:'tuesday-border-start',description:'Borderlands en de Toscaanse heuvels, verbonden met een duidelijke heen-en-terugverbinding.',edges:['tuesday-border-route','tuesday-border-close','tuesday-border-to-pienza','pienza-route','pienza-close','-tuesday-border-to-pienza']},
 {id:'four-gpx-grand-tour',name:'Vier GPX-regio’s · Grand Tour',category:'combined',start:'leuven-city-start',description:'Alle vier GPX-rondes en hun lusafsluitingen, verbonden via vier kronkelende landwegen.',edges:TOTAL_ALL_EDGES},
 {id:'coast-gpx-grand-tour',name:'Total Big',category:'big',start:'tuesday-flanders-start',description:'Vlaanderens Mooiste en Borderlands, via de kronkelende verbindingsweg heen en terug: circa 64 km.',edges:TOTAL_BIG_EDGES},
 {id:'total-all',name:'Total All',category:'big',start:'leuven-city-start',description:'Alle vier GPX-regio’s in één ronde: circa 122 km. Total Medium blijft de aparte kust-, Sahara-, MTB- en Alpenronde.',edges:TOTAL_ALL_EDGES}
];
const WORLD_ROAD_CIRCUIT_KINDS = new Set(['coast', 'connector', 'wind', 'track', 'gpx-climb', 'gpx-descent', 'gpx-route', 'gpx-connector']);
export function isWorldCircuit(graph,circuit) {
 try { return compileWorldCircuit(graph,circuit).legs.length>0; }
 catch { return false; }
}
export function isWorldRoadCircuit(graph, circuit) {
 try {
  const compiled = compileWorldCircuit(graph, circuit);
  const segments = new Map(graph.segments.map(segment => [segment.id, segment]));
  return compiled.legs.length > 0 && compiled.legs.every(leg => WORLD_ROAD_CIRCUIT_KINDS.has(segments.get(leg.edgeId)?.kind));
 } catch { return false; }
}
export function resolveWorldRaceConfig({graph, circuit, storedRace = {}, params = new URLSearchParams()}) {
 const difficulty = ['below', 'around', 'above'].includes(params.get('raceDifficulty')) ? params.get('raceDifficulty')
  : ['below', 'around', 'above'].includes(storedRace.difficulty) ? storedRace.difficulty : 'around';
 const requested = params.has('race') ? params.get('race') === '1' : storedRace.enabled === true;
 return Object.freeze({enabled: !!circuit && isWorldRoadCircuit(graph, circuit) && requested, difficulty});
}
export function compileWorldCircuit(graph,circuit,{allowOpen=false,includeProfileLegs=false}={}) {
 const edges=new Map(graph.segments.map(s=>[s.id,s]));let node=circuit.start;const legs=[];
 for(const entry of circuit.edges){const reverse=entry.startsWith('-'),id=reverse?entry.slice(1):entry,edge=edges.get(id);if(!edge)throw new Error(`Unknown edge ${id}`);const from=reverse?edge.to:edge.from,to=reverse?edge.from:edge.to;if(from!==node)throw new Error(`Circuit ${circuit.id} disconnected at ${id}: expected ${node}, got ${from}`);legs.push({edgeId:id,fromNodeId:from,toNodeId:to,reverse});node=to;}
 if(allowOpen ? node===circuit.start : node!==circuit.start)throw new Error(allowOpen ? `Route ${circuit.id} must have a distinct finish` : `Circuit ${circuit.id} is not closed`);
 const sums=new Map(graph.nodes.map(n=>[n.id,{sum:0,count:0,node:n}]));
 for(const e of graph.segments){const p=e.elevationProfile||[],a=Number(p[0]?.[1]??e.profileBaseMeters??0),b=Number(p.at(-1)?.[1]??e.profileBaseMeters??0);for(const [id,h] of [[e.from,a],[e.to,b]]){const v=sums.get(id);v.sum+=h;v.count++;}}
 const height=id=>{const v=sums.get(id),h=Number(v.node.elevationMeters);return Number.isFinite(h)?h:v.sum/Math.max(v.count,1)};
 let distanceMeters=0;
 const runtimeLegs=legs.map(leg=>{
  const edge=edges.get(leg.edgeId),raw=(edge.elevationProfile?.length?edge.elevationProfile:[[0,edge.profileBaseMeters||0],[edge.lengthMeters,edge.profileBaseMeters||0]]).map(p=>[...p]);
  if(raw[0][0]>0)raw.unshift([0,raw[0][1]]);if(raw.at(-1)[0]<edge.lengthMeters)raw.push([edge.lengthMeters,raw.at(-1)[1]]);
  const startOffset=height(edge.from)-raw[0][1],endOffset=height(edge.to)-raw.at(-1)[1];
  const profile=raw.map(p=>[p[0],p[1]+startOffset+(endOffset-startOffset)*p[0]/edge.lengthMeters]);
  const sampleElevation=createElevationProfileSampler(profile);
  let sampleRecordedElevation=sampleElevation;
  if(edge.sourceElevationProfile?.length){
    const src=edge.sourceElevationProfile,lo=height(edge.from)-src[0][1],hi=height(edge.to)-src.at(-1)[1];
    sampleRecordedElevation=createElevationProfileSampler(src.map(([m,y])=>[m,y+lo+(hi-lo)*m/edge.lengthMeters]));
  }
  const runtimeLeg={...leg,edge,lengthMeters:edge.lengthMeters,startMeters:distanceMeters,sampleElevation,sampleRecordedElevation};
  distanceMeters+=edge.lengthMeters;return runtimeLeg;
 });
 const elevationAt=progress=>{
  const leg=runtimeLegs.find(item=>progress<=item.startMeters+item.lengthMeters)||runtimeLegs.at(-1);
  const local=Math.max(0,Math.min(leg.lengthMeters,progress-leg.startMeters));
  return leg.sampleRecordedElevation(leg.reverse?leg.lengthMeters-local:local);
 };
 let ascentMeters=0,previous=elevationAt(0);
 for(let progress=25;progress<distanceMeters;progress+=25){const current=elevationAt(progress);ascentMeters+=Math.max(0,current-previous);previous=current;}
 ascentMeters+=Math.max(0,elevationAt(distanceMeters)-previous);
 return {...circuit,legs,...(includeProfileLegs?{profileLegs:runtimeLegs}:{}),distanceMeters,ascentMeters,finishNodeId:node,closed:node===circuit.start};
}
