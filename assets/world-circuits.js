import {SCENIC_LOOP_GRAPH} from './scenic-loop-world.mjs?v=9';
import {expeditionCircuits} from './expedition-routes.mjs?v=14';
import { createElevationProfileSampler } from './world-route-runtime.js?v=45';
import { WORLD_MAP_GRAPH, VENTOUX_WORLD_CIRCUITS, ALBULA_WORLD_CIRCUITS } from './world-map-graph.js?v=66';
import { SCENIC_WORLD_CIRCUITS } from './scenic-world-itineraries.mjs?v=2';
import {WINDY_BAY_PUBLIC_REVISION,windyBayReverse} from './windy-bay-mode.mjs?v=1';
import { HERRIOT_CIRCUITS,HERRIOT_SHORT_CIRCUITS } from './james-herriot-itineraries.mjs';
import {herriotPhysicalCourseRevision} from './herriot-course-revision.mjs';

/** Closed, directed circuits on the shared Worldmap graph. A minus prefix rides an edge backwards. */
const NETWORK_ROADS=WORLD_MAP_GRAPH.segments.filter(segment=>!['trail','sand','rail-route'].includes(segment.kind));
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
const TOTAL_BIG_EDGES=['tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','tuesday-flanders-to-border', 'flanders-ridge-to-border-start','tuesday-border-route','tuesday-border-close','-flanders-ridge-to-border-start', '-tuesday-flanders-to-border','tuesday-flanders-access'];
const TOTAL_ALL_EDGES=['leuven-city-route','leuven-city-close','leuven-to-tuesday-flanders','tuesday-flanders-access','tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','tuesday-flanders-to-border', 'flanders-ridge-to-border-start','tuesday-border-route','tuesday-border-close','border-start-outbound-to-pienza','border-pienza-common-north','border-pienza-common-tail','border-pienza-entry-south','pienza-close','pienza-route','-border-pienza-return-south','-border-pienza-common-tail','-border-pienza-common-north','-border-return-north-branch','border-grand-return-to-flanders','-tuesday-flanders-to-border','-leuven-to-tuesday-flanders'];
import {FLANDERS_NETWORK_CIRCUITS} from './flanders-network.mjs';
import {presentFlandersRoute} from './flanders-route-presentation.mjs?v=1';
export const WORLD_CIRCUITS = [
 ...FLANDERS_NETWORK_CIRCUITS,
 {id:'tuesday-group-ride-flanders-reverse',name:'Vlaanderens Mooiste · terug',category:'hills',region:'Vlaanderen',countryCodes:['BE'],start:'tuesday-flanders-start',description:'De bestaande Vlaamse ronde in omgekeerde richting. Paterberg en Oude Kwaremont worden afgedaald.',edges:['-tuesday-flanders-close','-tuesday-flanders-route']},
 {id:'mountain-of-death',name:'Mountain of Death',category:'mountain',start:'mountain-death-a',description:'Oorspronkelijke RGT-spiraal: elf steeds kortere hellingen, volledige ronde zonder geometriewijziging.',edges:['mountain-death-native-ascent','mountain-death-native-descent','mountain-death-native-flat-return']},
 {id:'mountain-of-death-reverse',catalogHidden:true,catalogReplacementId:'mountain-of-death',name:'Mountain of Death omgekeerd',category:'mountain',start:'mountain-death-a',description:'De volledige oorspronkelijke spiraal in tegengestelde richting.',edges:['-mountain-death-native-flat-return','-mountain-death-native-descent','-mountain-death-native-ascent']},
 {id:'alpine-valley',name:'Alpine Valley',category:'mountain',start:'alpine-valley-a',description:'Onze oorspronkelijke 3D Alpine Valley ronde, via Greenfell aangesloten op de wereldkaart.',edges:['alpine-valley-native-a-b','alpine-valley-native-b-a']},
 {id:'alpine-valley-reverse',name:'Alpine Valley omgekeerd',category:'mountain',start:'alpine-valley-a',description:'De originele ronde in tegenrichting.',edges:['-alpine-valley-native-b-a','-alpine-valley-native-a-b']},
 {id:'greenfell-alpine-valley',name:'Greenfell & Alpine Valley',category:'combined',start:'hill-gate',description:'Greenfell, een volledige Valley ronde plus de halve doorrit bij de noordelijke uitgang, en terug over Greenfell.',edges:['greenfell-climb','greenfell-valley-link','valley-link-to-a','alpine-valley-native-a-b','alpine-valley-native-b-a','alpine-valley-native-a-b','valley-b-to-link','-greenfell-valley-link','greenfell-descent']},
 {id:'greenfell-alpine-valley-reverse',name:'Greenfell & Alpine Valley omgekeerd',category:'combined',start:'hill-gate',description:'Greenfell, een volledige Valley ronde plus de halve doorrit bij de noordelijke uitgang, en terug over Greenfell.',edges:['-greenfell-descent','greenfell-valley-link','-valley-b-to-link','-alpine-valley-native-a-b','-alpine-valley-native-b-a','-alpine-valley-native-a-b','-valley-link-to-a','-greenfell-valley-link','-greenfell-climb']},
 {id:'leckhampton',name:'Leckhampton – vloeiende ronde',category:'mountain',start:'leckhampton-a',description:'Engelse LiDAR-route: 10,646 km originele geometrie plus een 151 m ontworpen verbinding die beide omkeerders vervangt. De originele 11,876 km-route blijft behouden.',edges:['leckhampton-native-a-b','leckhampton-native-b-a']},
 {id:'leckhampton-reverse',name:'Leckhampton – vloeiende ronde omgekeerd',category:'mountain',start:'leckhampton-a',description:'Dezelfde aangepaste LiDAR-ronde in tegenrichting; 151 m ontworpen verbinding.',edges:['-leckhampton-native-b-a','-leckhampton-native-a-b']},
 {id:'alpine-valley-leckhampton',name:'Alpine Valley & Leckhampton',category:'combined',start:'alpine-valley-a',description:'Beide volledige rondes (Leckhampton met 151 m ontworpen correctie) plus doorritten naar de twee aansluitpunten.',edges:['alpine-valley-native-a-b','alpine-valley-native-b-a','alpine-valley-native-a-b','valley-north-leck-link','leckhampton-native-a-b','leckhampton-native-b-a','leckhampton-native-a-b','leck-south-valley-link']},
 {id:'alpine-valley-leckhampton-reverse',name:'Alpine Valley & Leckhampton omgekeerd',category:'combined',start:'alpine-valley-a',description:'Dezelfde volledige combinatie in tegenrichting.',edges:['-leck-south-valley-link','-leckhampton-native-a-b','-leckhampton-native-b-a','-leckhampton-native-a-b','-valley-north-leck-link','-alpine-valley-native-a-b','-alpine-valley-native-b-a','-alpine-valley-native-a-b']},
 {id:'track-one',name:'Track · eigen tempo',category:'flat',start:'track-gate',description:'Eén kilometer per ronde op de atletiekbaan.',edges:['track-loop']},
 ...expeditionCircuits,
 ...SCENIC_LOOP_GRAPH.circuits,
 {id:'coast-short',name:'Korte kustronde',category:'flat',start:'coast-start',description:'Een snelle ronde langs de kust en terug naar de baai.',edges:['coast-west','bay-to-coast-start']},
 {id:'coast-long',name:'Kust & binnenland',category:'flat',start:'bay-junction',description:'Langs de kust en via het groene binnenland terug naar de baai.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','hill-to-bay']},
 {id:'windy-ride',name:'Windkloof – tegenwind (4–7 Bft)',category:'flat',start:'coast-start',description:'10 km windkloof met Bft 4–7 tegenwind; via de vallei terug naar de start.',edges:['windy-canyon','bay-to-coast-start']},
 {id:'coast-greenfell',name:'Kust & Greenfell',category:'big',start:'coast-start',description:'West- en oostkust, daarna via Greenfell terug naar de kuststart.',edges:['coast-west','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']},
 {id:'windy-greenfell',name:'Windkloof & Greenfell – tegenwind (4–7 Bft)',category:'big',start:'coast-start',description:'10 km windkloof met Bft 4–7 tegenwind, daarna oostkust en Greenfell; elders gelden je eigen windinstellingen.',edges:['windy-canyon','coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','bay-to-coast-start']},
 {id:'pine-mtb',name:'Pine Hollow MTB',category:'hills',start:'pine-trailhead',description:'15 km bos en technische bochten met een korte verharde aansluiting.',edges:['pine-hollow-mtb']},
 {id:'pine-mtb-reverse',name:'Pine Hollow MTB – omgekeerd',category:'hills',start:'pine-trailhead',description:'Dezelfde bosronde andersom, met de beklimmingen en afdalingen in omgekeerde volgorde.',edges:['-pine-hollow-mtb']},
 {id:'sahara',name:'Sahara Dunes',category:'hills',start:'coast-start',description:'Onzichtbare route door zwaar zand, met korte duinen tot 15%.',edges:['sahara-dunes']},
 {id:'sahara-coast',name:'Sahara & kust',category:'hills',start:'coast-start',description:'Zwaar zand door de duinen, gevolgd door een rustige kustlus.',edges:['sahara-dunes','coast-west','bay-to-coast-start']},
 {id:'forest-mountains',name:'Bos & Greenfell',category:'big',start:'pine-trailhead',description:'Technische MTB, Greenfell en terug via de baai.',edges:['pine-hollow-mtb','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay','coast-east','east-bay-to-pine-trailhead']},
 {id:'greenfell',name:'Greenfell ronde',category:'hills',start:'hill-gate',description:'Een middelgebergteklim met een eigen afdaling.',edges:['greenfell-climb','greenfell-descent']},
 {id:'bay-hills',name:'Baai & Greenfell',category:'hills',start:'bay-junction',description:'Langs de kust naar Greenfell en via de vallei terug.',edges:['coast-east','east-bay-to-pine-trailhead','pine-trailhead-to-hill','greenfell-climb','greenfell-descent','hill-to-bay']},
 {id:'stelvio',name:'Stelvio ronde',category:'mountain',start:'stelvio-gate',description:'Beklim de Stelvio en volg de afdaling en de dalweg rond de berg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-two',name:'Stelvio × 2',category:'mountain',start:'stelvio-gate',description:'Twee volledige Stelvio-ronden via de afdaling en dalweg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'stelvio-three',name:'Stelvio × 3',category:'mountain',start:'stelvio-gate',description:'Drie volledige Stelvio-ronden via de afdaling en dalweg.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate']},
 {id:'all-climbs',name:'Alle bergen',category:'big',start:'stelvio-gate',description:'Over de Stelvio, via de dalweg naar Greenfell en terug.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','-hill-to-bay','greenfell-climb','greenfell-descent','-stelvio-gate-to-hill']},
 {id:'stelvio-pienza-xl',name:'Stelvio & Toscane XL',category:'big',start:'stelvio-gate',description:'Twee Stelvio-klimmen en de Pienza-lus, verbonden via de alpinepoort.',edges:['stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','alpine-junction-to-stelvio-gate','stelvio-ai-climb','stelvio-ridge-continuation','stelvio-valley-return','-coast-to-track','bay-to-pienza-high','pienza-route','pienza-close','-bay-to-pienza-high','coast-to-track','alpine-junction-to-stelvio-gate']},
 {id:'ultimate',name:'Total Medium',category:'big',start:'bay-junction',description:'Kust, Sahara, Pine Hollow MTB, Greenfell, Stelvio en de atletiekbaan: alle kerngebieden in één middellange wereldronde.',edges:TOTAL_MEDIUM_EDGES},
 {id:'leuven-city',name:'Leuven · Bochtenwerk & Korte Klimmen',category:'flat',start:'leuven-city-start',description:'15.4 km met veel bochten en korte klimmen, plus een duidelijk gemarkeerde synthetische sluiting van 0.1 km.',edges:['leuven-city-route','leuven-city-close']},
 {id:'tuesday-group-ride-flanders',name:'Vlaanderens Mooiste',category:'hills',region:'Vlaanderen',countryCodes:['BE'],start:'tuesday-flanders-start',description:'19.9 km geregistreerde GPX door Vlaanderen plus 1.8 km synthetische sluitingsweg.',edges:['tuesday-flanders-route','tuesday-flanders-close']},
 {id:'tuesday-group-ride-border',name:'Borderlands · Epische Grensrit',category:'mountain',start:'tuesday-border-start',description:'30.2 km geregistreerde GPX plus 3.6 km synthetische sluitingsweg.',edges:['tuesday-border-route','tuesday-border-close']},
 {id:'pienza',name:'Pienza - Toscaanse Heuvels',category:'mountain',start:'pienza-finish',description:'Nieuwe virtuele lus vanaf Pienza: eerst La Balza, daarna La Rampa. De routegeometrie is opnieuw ontworpen en is geen exacte GPX-track.',edges:['pienza-close','pienza-route']},
 {id:'pienza-reverse',name:'Pienza - Toscane omgekeerd',category:'mountain',start:'pienza-finish',description:'Tegenrichting van de opnieuw ontworpen virtuele Pienza-lus; de klimsegmenten hebben eigen tegenrichtingprofielen.',edges:['-pienza-route','-pienza-close']},
 {id:'lowlands-duo',name:'Lowlands Duo · Leuven & Vlaanderen',category:'big',start:'leuven-city-start',description:'Rijd Leuven en Vlaanderen achter elkaar via de gezamenlijke landweg en de aparte toegangsweg.',edges:['leuven-city-route','leuven-city-close','leuven-to-tuesday-flanders','tuesday-flanders-access','tuesday-flanders-route','tuesday-flanders-close','-tuesday-flanders-access','-leuven-to-tuesday-flanders']},
 {id:'borderlands-pienza-duo',name:'Borderlands & Toscane · Duo',category:'big',start:'tuesday-border-start',description:'Een complete Borderlands-lus, daarna de Pienza-lus via een aparte heen- en terugweg met gedeelde Toscana-landweg.',edges:['tuesday-border-route','tuesday-border-close','border-start-outbound-to-pienza','border-pienza-common-north','border-pienza-common-tail','border-pienza-entry-south','pienza-close','pienza-route','-border-pienza-return-south','-border-pienza-common-tail','-border-pienza-common-north','-border-return-north-branch','-border-start-to-pienza-low']},
 {id:'four-gpx-grand-tour',catalogHidden:true,catalogReplacementId:'total-all',name:'Vier GPX-regio’s · Grand Tour',category:'combined',start:'leuven-city-start',description:'Alle vier GPX-rondes en hun lusafsluitingen, verbonden via vier kronkelende landwegen.',edges:TOTAL_ALL_EDGES},
 {id:'coast-gpx-grand-tour',name:'Total Big',category:'big',start:'tuesday-flanders-start',description:'Vlaanderens Mooiste en Borderlands, via de kronkelende verbindingsweg heen en terug: circa 64 km.',edges:TOTAL_BIG_EDGES},
 {id:'total-all',name:'Total All · Leuven tot Toscane',category:'big',start:'leuven-city-start',description:"Alle vier GPX-regio's in één volledige ronde, verbonden via de lussen en landwegen. Total Medium blijft de aparte kust-, Sahara-, MTB- en Alpenronde.",edges:TOTAL_ALL_EDGES},
 ...SCENIC_WORLD_CIRCUITS,...VENTOUX_WORLD_CIRCUITS,...ALBULA_WORLD_CIRCUITS,...HERRIOT_CIRCUITS,...HERRIOT_SHORT_CIRCUITS
].map(route=>presentFlandersRoute(route,WORLD_MAP_GRAPH));
if(WINDY_BAY_PUBLIC_REVISION){const reverse=windyBayReverse(WORLD_CIRCUITS.find(c=>c.id==='fjord-frost-windy'));if(reverse)WORLD_CIRCUITS.push(reverse);}
const WORLD_ROAD_CIRCUIT_KINDS = new Set(['coast', 'connector', 'wind', 'track', 'gpx-climb', 'gpx-descent', 'gpx-route', 'gpx-connector', 'designed-climb']);
// Catalogue aliases only. Direct ride links, saved IDs and source itineraries remain intact.
export function canonicalWorldCatalogueId(id) {
  const route=WORLD_CIRCUITS.find(item=>item.id===id);
  return route?.catalogHidden&&route.catalogReplacementId?route.catalogReplacementId:id;
}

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
 const requested = params.has('race') ? params.get('race') === '1' :
  typeof storedRace?.enabled==='boolean'?storedRace.enabled:swiftRaceDefault(circuit?.id);
 return Object.freeze({enabled: !!circuit && isWorldRoadCircuit(graph, circuit) && requested, difficulty});
}
export function compileWorldCircuit(graph,circuit,{allowOpen=false,includeProfileLegs=false}={}) {
 if(graph.windyBayBaseGraph){if(!allowOpen&&graph.windyBayCatalogueRoutes?.[circuit.id])circuit=graph.windyBayCatalogueRoutes[circuit.id];else if(!allowOpen&&!circuit.windyBaySourceRevision)return compileWorldCircuit(graph.windyBayBaseGraph,circuit,{allowOpen,includeProfileLegs});}
 circuit=migratePineTrailheadCircuit(graph,migrateHillGateCircuit(graph,circuit,{allowOpen}),{allowOpen});
 const edges=new Map(graph.segments.map(s=>[s.id,s]));let node=circuit.start;const legs=[];
 for(const entry of circuit.edges){const reverse=entry.startsWith('-'),id=reverse?entry.slice(1):entry,edge=edges.get(id);if(!edge)throw new Error(`Unknown edge ${id}`);if((edge.hillRoundaboutPhysical||edge.pineRoundaboutPhysical)&&edge.allowedDirections&&!edge.allowedDirections[reverse?'reverse':'forward'])throw new Error(`Circuit ${circuit.id} uses prohibited direction on ${id}`);const from=reverse?edge.to:edge.from,to=reverse?edge.from:edge.to;if(from!==node)throw new Error(`Circuit ${circuit.id} disconnected at ${id}: expected ${node}, got ${from}`);legs.push({edgeId:id,fromNodeId:from,toNodeId:to,reverse});node=to;}
 if(allowOpen ? node===circuit.start : node!==circuit.start)throw new Error(allowOpen ? `Route ${circuit.id} must have a distinct finish` : `Circuit ${circuit.id} is not closed`);
 if(circuit.physicalCourseRevision){
  const physicalLegs=legs.map(l=>({...l,edge:edges.get(l.edgeId)}));
  const courseRevision=herriotPhysicalCourseRevision(graph,physicalLegs,circuit.physicalCourseRevision);
  circuit={...circuit,courseRevision,recordKey:circuit.id+'@'+courseRevision};
 }
 if(graph.pineTerrainLedRevision&&legs.some(l=>l.edgeId==='pine-hollow-mtb')){const revision=[circuit.courseRevision,graph.pineTerrainLedRevision].filter(Boolean).join('+');circuit={...circuit,courseRevision:revision,recordKey:circuit.id+'@'+revision};}
 const sums=new Map(graph.nodes.map(n=>[n.id,{sum:0,count:0,node:n}]));
 for(const e of graph.segments){const p=e.elevationProfile||[],a=Number(p[0]?.[1]??e.profileBaseMeters??0),b=Number(p.at(-1)?.[1]??e.profileBaseMeters??0);for(const [id,h] of [[e.from,a],[e.to,b]]){const v=sums.get(id);v.sum+=h;v.count++;}}
 const height=id=>{const v=sums.get(id),h=Number(v.node.elevationMeters);return Number.isFinite(h)?h:v.sum/Math.max(v.count,1)};
 let distanceMeters=0;
 const runtimeLegs=legs.map(leg=>{
  const edge=edges.get(leg.edgeId),raw=(edge.elevationProfile?.length?edge.elevationProfile:[[0,edge.profileBaseMeters||0],[edge.lengthMeters,edge.profileBaseMeters||0]]).map(p=>[...p]);
  if(raw[0][0]>0)raw.unshift([0,raw[0][1]]);if(raw.at(-1)[0]<edge.lengthMeters)raw.push([edge.lengthMeters,raw.at(-1)[1]]);
  const startOffset=height(edge.from)-raw[0][1],endOffset=height(edge.to)-raw.at(-1)[1];
  const profile=raw.map(p=>[p[0],p[1]+startOffset+(endOffset-startOffset)*p[0]/edge.lengthMeters]);
  const sampleElevation=edge.canonicalElevationAt??(edge.nativePoseAt?m=>edge.nativePoseAt(m).y:createElevationProfileSampler(profile));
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
  const sample=circuit.catalogueKind?leg.sampleElevation:leg.sampleRecordedElevation;
  return sample(leg.reverse?leg.lengthMeters-local:local);
 };
 let ascentMeters=0,previous=elevationAt(0);
 for(let progress=25;progress<distanceMeters;progress+=25){const current=elevationAt(progress);ascentMeters+=Math.max(0,current-previous);previous=current;}
 ascentMeters+=Math.max(0,elevationAt(distanceMeters)-previous);
 const groupedClimbs=hillGateRouteClimbs(graph,legs);
 return {...circuit,legs,...(includeProfileLegs?{profileLegs:runtimeLegs}:{}),...(groupedClimbs.length?{groupedClimbs}:{}),distanceMeters,ascentMeters,finishNodeId:node,closed:node===circuit.start};
}
import {swiftRaceDefault} from './swift-street-layout.mjs?v=1';
import {migrateHillGateCircuit} from './hill-gate-roundabout.mjs?v=3';
import {migratePineTrailheadCircuit} from './pine-trailhead-roundabout.mjs?v=2';

import {hillGateRouteClimbs} from './hill-gate-climb-group.mjs?v=1';
