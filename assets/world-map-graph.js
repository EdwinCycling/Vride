import {applyLeckSnowridgeProfile} from './leck-snowridge-fork.mjs?v=5';
import {SCENIC_LOOP_GRAPH,SCENIC_LOOPS} from './scenic-loop-world.mjs?v=9';
import {expeditionSegments,expeditionNodes,expeditionAccessRoads,expeditionJunctions} from './expedition-routes.mjs?v=14';
import {BAY_PIENZA_REVIEW,bayPienzaReviewProfile} from './bay-pienza-reroute.mjs';
import {addNativeMountainDeathGraph,DEATH_NODES} from './native-mountain-death-world.mjs';
import { addNativeLeckhamptonGraph, LECK_NODES } from './native-leckhampton-world.mjs';
import { addNativeValleyGraph, VALLEY_NODES } from './native-valley-world.mjs';
import { addHerriotGraph, HERRIOT_NODES } from './james-herriot-world.mjs';
import { STELVIO_VALLEY_RETURN } from './stelvio-valley-return-data.js?v=1';
import { STELVIO_ROUTE_DATA as STELVIO } from './stelvio-route-data.js?v=1';
import { pienzaForwardCourse } from './pienza-forward.js?v=3';
import { WORLD_GPX_ROUTES } from './world-gpx-route-data.js?v=4';
import { borderlandsConnectorPolyline, simplifyBorderlandsConnectorMap } from './borderlands-pienza-links.js?v=1';
import { installVentouxWorld } from './ventoux-runtime/world-install.mjs';
import { installAlbulaWorld } from './albula-runtime/world-install.mjs';
import {addFlandersNetworkGraph} from './flanders-network.mjs';

function pineHollowSwitchbackPoints() {
  const points = [[770, 290], [773, 283], [775, 270]];
  const laneCount = 16, laneSpacing = 5.6, top = 238.5, bottom = 270;
  for (let lane = 0; lane < laneCount; lane++) {
    const x = 775 + lane * laneSpacing;
    const climbsNorth = lane % 2 === 0;
    const endY = climbsNorth ? top : bottom;
    points.push([x, endY]);
    if (lane < laneCount - 1) {
      const turn = climbsNorth ? -7 : 7, turnY = endY + turn;
      points.push([x, turnY], [x + laneSpacing * 0.25, turnY + turn * 0.45],
        [x + laneSpacing * 0.75, turnY + turn * 0.45], [x + laneSpacing, turnY]);
    }
  }
  // A broad outer return keeps the many switchbacks connected without crossing
  // the track oval or the paved East Bay and hill connectors.
  points.push([859, 277], [863, 279], [865, 275], [865, 250], [865, 230], [862, 222],
    [850, 220], [820, 220], [790, 220], [760, 220], [758, 235], [758, 258], [760, 275], [770, 290]);
  return points;
}

// The fictional Pine loop used a straight -12% final descent into the
// trailhead's level pavement and rising connector. Keep the 15 km loop, the
// 24 m final drop and every preceding control unchanged, and give the last
// 50 m a genuine gradual run-out instead. The small compensating gradient
// stays below 15%; this is authored virtual geometry, not a measured GPX.
function pineHollowFinishTaper() {
  const old=.12, peak=(24-old*35)/140;
  const ramp=(d,length,g0,g1)=>g0*d+(g1-g0)*(d/2-length*Math.sin(Math.PI*d/length)/(2*Math.PI));
  const prior=20*old, afterRise=prior+ramp(30,30,old,peak), afterCruise=afterRise+100*peak;
  const drop=d=>d<=20?old*d:d<=50?prior+ramp(d-20,30,old,peak):d<=150?afterRise+(d-50)*peak:afterCruise+ramp(d-150,50,peak,0);
  return Array.from({length:40},(_,i)=>{const d=(i+1)*5;return [14800+d,d===200?30:Number((54-drop(d)).toFixed(8))];});
}

const STELVIO_START = STELVIO.climbMapPoints[0];
const STELVIO_PASS = STELVIO.climbMapPoints.at(-1);
const STELVIO_RIDGE_MAP=STELVIO.ridgeMapPoints.map(([x,y],index)=>{
  const dx=x-STELVIO_PASS[0],dy=y-STELVIO_PASS[1],t=Math.min(1,index/2),a=Math.PI*t*t*(3-2*t),c=Math.cos(a),s=Math.sin(a);
  return [STELVIO_PASS[0]+dx*c-dy*s,STELVIO_PASS[1]+dx*s+dy*c];
});
const STELVIO_EXIT = STELVIO_RIDGE_MAP.at(-1);
const STELVIO_WORLD_ORIGIN = [3400, -1200];
const STELVIO_ROTATION_RADIANS = 35 * Math.PI / 180;
const STELVIO_ROTATION_COS = Math.cos(STELVIO_ROTATION_RADIANS), STELVIO_ROTATION_SIN = Math.sin(STELVIO_ROTATION_RADIANS);
const rotateStelvioPoint = ([x, y]) => [x * STELVIO_ROTATION_COS - y * STELVIO_ROTATION_SIN, x * STELVIO_ROTATION_SIN + y * STELVIO_ROTATION_COS];
const STELVIO_CLIMB_GEOMETRY = STELVIO.rideGeometry.climbRidePoints.map(rotateStelvioPoint);
// Place the descent on the far side of the virtual pass. Rotate gradually over
// the first 300 m to retain the approach tangent and the recorded hairpins.
let ridgeDistance=0;
const ridgePoints=STELVIO.rideGeometry.ridgeRidePoints;
const STELVIO_RIDGE_GEOMETRY=ridgePoints.map(([x,z],index)=>{
  if(index) ridgeDistance+=Math.hypot(x-ridgePoints[index-1][0],z-ridgePoints[index-1][1]);
  const t=Math.min(1,ridgeDistance/300),angle=Math.PI*t*t*(3-2*t),c=Math.cos(angle),s=Math.sin(angle);
  return rotateStelvioPoint([x*c-z*s,x*s+z*c]);
});

const WORLD_MAP_METERS_PER_UNIT = 20;
const WORLD_MAP_WORLD_OFFSET = [5031.25 - 881.14 * WORLD_MAP_METERS_PER_UNIT, -464.39 - 214.82 * WORLD_MAP_METERS_PER_UNIT];
const mapPointToWorld = ([x, y]) => [x * WORLD_MAP_METERS_PER_UNIT + WORLD_MAP_WORLD_OFFSET[0], y * WORLD_MAP_METERS_PER_UNIT + WORLD_MAP_WORLD_OFFSET[1]];
const roadLength = points => points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0);
function smoothMapRoad(points, samplesPerBend = 5) {
  const padded = [points[0], ...points, points.at(-1)], curve = [];
  for (let index = 1; index < padded.length - 2; index++) {
    const [p0, p1, p2, p3] = padded.slice(index - 1, index + 3);
    for (let step = 0; step < samplesPerBend; step++) {
      const t = step / samplesPerBend, t2 = t * t, t3 = t2 * t;
      const point = [0, 1].map(axis => 0.5 * ((2 * p1[axis]) + (-p0[axis] + p2[axis]) * t
        + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2
        + (-p0[axis] + 3 * p1[axis] - 3 * p2[axis] + p3[axis]) * t3));
      curve.push(point.map(value => +value.toFixed(2)));
    }
  }
  curve.push(points.at(-1));
  return curve;
}
const GPX_WORLD_NODES = WORLD_GPX_ROUTES.flatMap(route => {
  const transformed = pienzaForwardCourse(route, WORLD_MAP_METERS_PER_UNIT);
  const authoredPienza = route.id === 'pienza' && transformed !== route;
  const routeStem = route.id.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
  const mapStart = transformed.mapStart || route.mapStart;
  const mapEnd = transformed.mapEnd || route.mapEnd;
  const worldPosition = mapPointToWorld(mapStart);
  return [
    { id: `${routeStem}-start`, name: `${route.title} start`, kind: 'start', x: mapStart[0], y: mapStart[1], elevationMeters: transformed.startElevationMeters ?? route.startElevationMeters, worldPosition },
    { id: `${routeStem}-finish`, name: `${route.title} finish`, kind: 'junction', x: mapEnd[0], y: mapEnd[1], elevationMeters: transformed.endElevationMeters ?? route.endElevationMeters, worldPosition: authoredPienza ? mapPointToWorld(mapEnd) : [worldPosition[0] + route.geometryPoints.at(-1)[0], worldPosition[1] + route.geometryPoints.at(-1)[1]] }
  ];
});
const GPX_ADDITIONAL_NODES = [
  { id:'border-grand-return-junction', name:'Borderlands returning fork', kind:'junction', x:(12700-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT, y:(2100-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT,elevationMeters:206.505,worldPosition:[12700,2100] },
  { id:'flanders-grand-junction', name:'Flanders ridge return fork', kind:'junction', x:(12057.632675422145-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT,y:(2892.446225621995-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT,elevationMeters:169.19858330766863,worldPosition:[12057.632675422145, 2892.446225621995] },
  { id:'border-pienza-north-junction', name:'Borderlands northern fork',kind:'junction', x:(14940-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT,y:(500-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT,elevationMeters:220,worldPosition:[14940,500] },
  { id:'border-pienza-south-junction', name:'Toscana southern fork',kind:'junction', x:(16820-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT,y:(8700-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT,elevationMeters:375,worldPosition:[16820,8700] },
  { id: 'border-pienza-common-junction', name: 'Toscana road junction', kind: 'junction', x: (16820-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT, y:(7000-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT, elevationMeters:250, worldPosition:[16820,7000] },
  { id: 'tuesday-flanders-junction', name: 'Vlaanderen road junction', kind: 'junction', x: 1148, y: 463,
    elevationMeters: WORLD_GPX_ROUTES.find(route => route.id === 'tuesdayFlanders').startElevationMeters, worldPosition: mapPointToWorld([1148, 463]) }
];
const GPX_MAP_NODES = [...GPX_WORLD_NODES, ...GPX_ADDITIONAL_NODES];
const GPX_ROUTE_SEGMENTS = WORLD_GPX_ROUTES.flatMap(recorded => {
  const route = pienzaForwardCourse(recorded, WORLD_MAP_METERS_PER_UNIT);
  const stem = route.id.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
  const start = `${stem}-start`, finish = `${stem}-finish`, routeLabel = route.title;
  const endPoint = route.geometryPoints.at(-1);
  return [
    { id: `${stem}-route`, name: routeLabel, kind: 'gpx-route', from: start, to: finish, lengthMeters: route.lengthMeters,
      landscape: `GPX route · ${routeLabel}`, profileBaseMeters: route.startElevationMeters, source: route.source,
      geometryPoints: route.geometryPoints, geometryPointSpacingMeters: 20, mapPoints: route.mapPoints,
      ...(route.pienzaMainClimbs ? { pienzaClimbRecords: route.pienzaMainClimbs } : {}),
      mapLabel: { x: route.mapStart[0], y: route.mapStart[1] - 13, text: `${routeLabel} · ${(route.lengthMeters / 1000).toFixed(1)} km` }, elevationProfile: route.elevationProfile, ...(route.forwardAlignment ? {forwardAlignment:route.forwardAlignment} : {}) },
    { id: `${stem}-close`, name: route.pienzaCloseClimbs ? `${routeLabel} - La Balza loop` : `${routeLabel} synthetic closing road`, kind: 'gpx-connector', from: finish, to: start,
      lengthMeters: route.closingLengthMeters, landscape: route.pienzaCloseClimbs ? 'Authored Pienza climb loop return' : 'Synthetic GPX loop closure', profileBaseMeters: route.endElevationMeters,
      source: route.pienzaCloseClimbs ? 'Authored virtual closure carrying the existing La Balza climb profile; not a recorded GPX road.' : `Synthetic mapped connector closing the ${route.source} endpoints; original GPX track and elevation are unchanged.`,
      ...(route.pienzaCloseClimbs ? { pienzaClimbRecords: route.pienzaCloseClimbs } : {}),
      ...(route.pienzaCloseClimbs ? { pienzaAuthoredLoop: true } : {}),
      geometryPoints: route.closeGeometryPoints, geometryPointSpacingMeters: Math.max(1, route.closingLengthMeters / Math.max(1, route.closeGeometryPoints.length - 1)),
      mapPoints: route.mapClosurePoints, mapLabel: { x: route.mapClosurePoints[Math.floor(route.mapClosurePoints.length / 2)][0], y: route.mapClosurePoints[Math.floor(route.mapClosurePoints.length / 2)][1] - 10, text: route.pienzaCloseClimbs ? `La Balza return ${(route.closingLengthMeters / 1000).toFixed(1)} km` : `Synthetic close ${(route.closingLengthMeters / 1000).toFixed(1)} km` }, elevationProfile: route.closeElevationProfile }
  ];
});
const GPX_LINK_NODES = [...GPX_MAP_NODES, { id: 'bay-junction', name: 'Bay junction', x: 340, y: 350, elevationMeters: 0 }];
const GPX_REGION_LINKS = [
  { from: 'leuven-city-start', to: 'tuesday-flanders-junction', id: 'leuven-to-tuesday-flanders', name: 'Leuven-Vlaanderen Road', bends: [[1023.9,348.9],[1050,366],[1075,382],[1100,400],[1123,423],[1140,443]] },
  { from:'tuesday-flanders-junction', to:'flanders-grand-junction', id:'tuesday-flanders-to-border', name:'Flanders Ridge Road west section' },
  { from:'flanders-grand-junction', to:'tuesday-border-start', id:'flanders-ridge-to-border-start', name:'Flanders Ridge Road east section' },
  { from: 'tuesday-flanders-junction', to: 'tuesday-flanders-start', id: 'tuesday-flanders-access', name: 'Vlaanderen Access Road', bends: [[1132,470],[1115,480]] },
  { from:'tuesday-border-finish', to:'border-pienza-common-junction', id:'border-finish-to-pienza-low', name:'Borderlands finish to Toscana junction' },
  { from:'tuesday-border-start', to:'border-pienza-north-junction', id:'border-start-outbound-to-pienza', name:'Borderlands outbound road' },
  { from:'border-pienza-north-junction', to:'border-pienza-common-junction', id:'border-pienza-common-north', name:'Shared northern country road' },
  { from:'border-pienza-common-junction', to:'border-pienza-south-junction', id:'border-pienza-common-tail', name:'Poggio della Toscana · shared ridge road' },
  { from:'border-pienza-south-junction', to:'pienza-finish', id:'border-pienza-entry-south', name:'Toscana approach' },
  { from:'border-pienza-south-junction', to:'pienza-finish', id:'border-pienza-return-south', name:'Toscana return fork' },
  { from:'tuesday-border-start', to:'border-grand-return-junction', id:'border-start-to-pienza-low', name:'Borderlands eastern return fork' },
  { from:'border-grand-return-junction', to:'border-pienza-north-junction', id:'border-return-north-branch', name:'Borderlands northern return road' },
  { from:'border-grand-return-junction', to:'flanders-grand-junction', id:'border-grand-return-to-flanders', name:'Grand Tour country-road return' },
  { from: 'bay-junction', to: 'pienza-start', id: 'bay-to-pienza-high', name: 'Bay to Pienza - high gateway', runtimeMapControls: [[524.58,303.04],[600,345],[700,400],[850,480],[1052.08,595.54],[1082.08,593.04],[1100,560],[1140,520],[1190,500],[1240,500],[1280,520],[1290,550],[1299.58,600.54]], displayMapControls: [[340,350],[525,455],[980,644],[1108,684],[1245,655],[1300,600]] },
].map(({ from, to, id, name, runtimeMapControls, displayMapControls, displayScale, bends }) => {
  const a = GPX_LINK_NODES.find(node => node.id === from), b = GPX_LINK_NODES.find(node => node.id === to);
  const authoredWorldPoints=borderlandsConnectorPolyline(id);
  const worldToMap=([x,z])=>[(x-WORLD_MAP_WORLD_OFFSET[0])/WORLD_MAP_METERS_PER_UNIT,(z-WORLD_MAP_WORLD_OFFSET[1])/WORLD_MAP_METERS_PER_UNIT];
  const controls = runtimeMapControls || (authoredWorldPoints ? authoredWorldPoints.map(worldToMap) : [[a.x, a.y], ...bends, [b.x, b.y]]);
  const runtimeMapPoints = authoredWorldPoints ? controls : smoothMapRoad(controls);
  const runtimeWorldPoints = authoredWorldPoints || runtimeMapPoints.map(mapPointToWorld);
  const startWorld = Array.isArray(a.worldPosition) ? a.worldPosition : [(a.x - 500) * 13.2, (a.y - 250) * 13.2];
  const endWorld = Array.isArray(b.worldPosition) ? b.worldPosition : [(b.x - 500) * 13.2, (b.y - 250) * 13.2];
  runtimeWorldPoints[0] = startWorld; runtimeWorldPoints[runtimeWorldPoints.length - 1] = endWorld;
  const geometryPoints = runtimeWorldPoints.map(([x, y]) => [+((x - startWorld[0]).toFixed(2)), +((y - startWorld[1]).toFixed(2))]);
  const mapPoints = authoredWorldPoints ? simplifyBorderlandsConnectorMap(authoredWorldPoints).map(worldToMap) : displayMapControls ? smoothMapRoad(displayMapControls) : displayScale ? smoothMapRoad(controls.map(([x, y]) => [340 + (x - controls[0][0]) * displayScale[0], 350 + (y - controls[0][1]) * displayScale[1]])) : runtimeMapPoints;
  mapPoints[0] = [a.x, a.y]; mapPoints[mapPoints.length - 1] = [b.x, b.y];
  const lengthMeters = Math.round(roadLength(geometryPoints));
  const fromHeight = Number(a.elevationMeters ?? 0), toHeight = Number(b.elevationMeters ?? 0);
  const bayReview=id===BAY_PIENZA_REVIEW.id?BAY_PIENZA_REVIEW:null;
  return { id, name, kind: 'gpx-connector', from, to, lengthMeters:bayReview?.lengthMeters??lengthMeters, ...(bayReview?{bayPienzaReview:bayReview}:{}), landscape: 'Rolling countryside road', profileBaseMeters: fromHeight,
    source: 'Authored virtual world-map connection between complete route networks; not recorded GPX geometry.',
    geometryPoints, ...(authoredWorldPoints ? {junctionFlowStart:false,junctionFlowEnd:false} : {}), geometryPointSpacingMeters: Math.max(20, lengthMeters / Math.max(1, geometryPoints.length - 1)),
    mapPoints, mapLabel: { x: mapPoints[Math.floor(mapPoints.length / 2)][0], y: mapPoints[Math.floor(mapPoints.length / 2)][1] - 10, text: name + ' · ' + ((bayReview?.lengthMeters??lengthMeters) / 1000).toFixed(1) + ' km' },
    elevationProfile: bayReview?bayPienzaReviewProfile(fromHeight,toHeight):id==='border-pienza-common-tail' ? [[0,250],[80,251.2],[200,257],[1100,345],[1500,371],[lengthMeters,375]]
      : ['border-pienza-entry-south','border-pienza-return-south'].includes(id) ? [[0,375],[100,375.3],[500,373],[lengthMeters-500,322],[lengthMeters-100,319.2],[lengthMeters,319]]
      : id==='border-grand-return-to-flanders' ? [[0,fromHeight],[40,fromHeight-.14],[100,fromHeight-1.6],[lengthMeters-100,toHeight+4.08],[lengthMeters,toHeight]] : [[0, fromHeight], [lengthMeters, toHeight]] };
});
export const WORLD_MAP_GRAPH = {
  id: 'coast-track-seed',
  title: 'Coast, track, Stelvio, hill and forest MTB loop',
  seaLevelMeters: 0,
  segmentDirection: 'bidirectional',
  startSegments: { 'pine-trailhead': 'pine-hollow-mtb', 'stelvio-gate': 'stelvio-ai-climb' },
  junctionControl: {
    defaultSide: 'left',
    cadencePauseSide: 'right',
    announceDistanceMeters: 120,
    decisionStripMeters: 24,
    pauseBelowRpm: 3,
    pauseDurationMs: 900
  },
  nodes: [
    { id: 'coast-start', name: 'Coast start', kind: 'start', x: 100, y: 410 },
    { id: 'bay-junction', name: 'Bay junction', kind: 'junction', x: 340, y: 350 },
    { id: 'east-bay', name: 'East bay', kind: 'junction', x: 850, y: 380 },
    { id: 'pine-trailhead', name: 'Pine Hollow trailhead', kind: 'junction', x: 770, y: 290, elevationMeters: 30 },
    { id: 'track-gate', name: 'Track gate · 100 m', kind: 'junction', x: 860, y: 170 },
    { id: 'track-alpine-junction', name: 'Alpine Junction', kind: 'junction', x: 881.14, y: 214.82, elevationMeters: 101, worldPosition: [5031.25, -464.39] },
    { id: 'hill-gate', name: 'Hill gate · 100 m', kind: 'junction', x: 560, y: 265 },
    { id: 'hill-summit', name: 'Greenfell summit · 415 m', kind: 'summit', x: 555, y: 105, elevationMeters: 415 },
    { id: 'stelvio-gate', name: 'Stelvio AI fork · 100 m', kind: 'junction', x: STELVIO_START[0], y: STELVIO_START[1], elevationMeters: STELVIO.virtualStartElevationMeters, worldPosition: STELVIO_WORLD_ORIGIN },
    { id: 'stelvio-pass', name: `Stelvio Pass · ${Math.round(STELVIO.virtualPassElevationMeters).toLocaleString('en-US')} m`, kind: 'summit', x: STELVIO_PASS[0], y: STELVIO_PASS[1], elevationMeters: STELVIO.virtualPassElevationMeters, worldOffsetFrom: 'stelvio-gate', worldOffset: STELVIO_CLIMB_GEOMETRY.at(-1) },
    { id: 'stelvio-ridge-end', name: `Stelvio valley · ${Math.round(STELVIO.virtualEndElevationMeters)} m`, kind: 'junction', x: STELVIO_EXIT[0], y: STELVIO_EXIT[1], elevationMeters: STELVIO.virtualEndElevationMeters, worldOffsetFrom: 'stelvio-pass', worldOffset: STELVIO_RIDGE_GEOMETRY.at(-1) },
    ...GPX_MAP_NODES
  ],
  segments: [
    {
      id: 'coast-west', name: 'West Coast Road', kind: 'coast', from: 'coast-start', to: 'bay-junction',
      lengthMeters: 3200, landscape: 'Coast · coves and low hills', profileBaseMeters: 0,
      mapPoints: [[100,410],[142,385],[184,390],[224,365],[266,372],[306,348],[340,350]], mapLabel: { x: 215, y: 407, text: 'West Coast Road' },
      elevationProfile: [[0,0],[300,0],[800,20],[1200,0],[1500,0],[2000,30],[2500,0],[2700,0],[2900,10],[3200,0]]
    },
    {
      id: 'windy-canyon', name: 'Windy Canyon', kind: 'wind', from: 'coast-start', to: 'bay-junction',
      lengthMeters: 10000, landscape: 'Windy Ride · storm canyon', profileBaseMeters: 0,
      geometryPoints: [[0,0],[-700,-500],[-1300,-1400],[-1450,-2300],[-1000,-3000],[-300,-3400],[700,-3350],[1550,-2900],[2300,-2100],[2900,-1400],[3168,-792]],
      geometryPointSpacingMeters: 5, geometryStretch: 1.1, startApproach: false,
      mapPoints: [[100,410],[48,370],[14,300],[12,220],[42,155],[95,125],[160,130],[215,165],[260,225],[310,300],[340,350]],
      mapLabel: {x:70,y:210,text:'WINDY CANYON · 10 KM'},
      elevationProfile: [[0,0],[500,0],[1200,10],[1800,10],[2400,0],[3000,0],[3800,12],[4400,12],[5100,0],[5700,0],[6500,12],[7200,4],[8000,4],[8800,14],[9400,4],[10000,0]]
    },
    {
      id: 'coast-east', name: 'East Coast Road', kind: 'coast', from: 'bay-junction', to: 'east-bay',
      lengthMeters: 6400, landscape: 'Coast · beaches and small headlands', profileBaseMeters: 0,
      mapPoints: [[340,350],[392,376],[448,382],[504,370],[562,356],[620,346],[676,338],[731,350],[788,368],[850,380]], mapLabel: { x: 625, y: 402, text: 'East Coast Road' },
      elevationProfile: [[0,0],[750,0],[1010,1],[1515,0],[2105,0],[2526,18],[3032,18],[3537,0],[4379,0],[4790,24],[5305,0],[6400,0]]
    },
    {
      id: 'coast-to-track', name: 'Bay to Alpine Junction', kind: 'connector', from: 'bay-junction', to: 'track-alpine-junction',
      lengthMeters: 9204, landscape: 'Coastal foothills · gentle rollers', profileBaseMeters: 0,
      mapPoints: [[340,350],[365,405],[500,425],[680,425],[830,420],[890,350],[900,270],[881.14,214.82]], mapLabel: { x: 606, y: 418, text: 'Bay to Alpine Junction' },
      elevationProfile: [[0,0],[417,0],[1043,6],[1666,15],[2292,14],[2916,26],[3646,36],[4378,34],[5208,50],[5833,61],[6354,57],[7083,71],[7812,81],[8333,79],[8958,91],[9204,96.6]]
    },
    {
      id: 'alpine-fork-to-track', name: 'Alpine Junction to Track Gate', kind: 'connector', from: 'track-alpine-junction', to: 'track-gate',
      lengthMeters: 596, landscape: 'Open foothills · Track Gate', profileBaseMeters: 101,
      mapPoints: [[881.14,214.82],[860,170]], mapLabel: { x: 853, y: 223, text: 'Track Gate · 0.6 km' },
      elevationProfile: [[0,101],[300,100],[596,100]]
    },
    {
      id: 'track-loop', name: '1 km Athletics Track', kind: 'track', from: 'track-gate', to: 'track-gate',
      lengthMeters: 1000, landscape: 'Track · level at 100 m', profileBaseMeters: 100,
      mapPoints: [[860,170],[845,140],[815,130],[785,145],[775,170],[785,195],[815,210],[845,200],[860,170]], mapLabel: { x: 812, y: 118, text: '1 km Track' },
      elevationProfile: [[0,100],[1000,100]]
    },
    {
      id: 'alpine-junction-to-stelvio-gate', name: 'Alpine Junction to Stelvio Fork', kind: 'connector', from: 'track-alpine-junction', to: 'stelvio-gate',
      lengthMeters: 2346, landscape: 'Open foothills · alpine fork', profileBaseMeters: 101,
      junctionFlowStart: false, junctionFlowEnd: false,
      geometryPoints: [[0,0],[-79,-2],[-179,-2],[-379,-2],[-729,-2],[-1079,-2],[-1379,-2],[-1631,-2],[-1631,-192],[-1631,-392],[-1631,-592],[-1631,-736]],
      geometryPointSpacingMeters: 5,
      mapPoints: [[881.14,214.82],[850,215],[800,215],[760,215],[712,215],[712,178]], mapLabel: { x: 785, y: 204, text: 'Alpine Fork · Stelvio' },
      elevationProfile: [[0,101],[600,103],[1200,104],[1800,102],[2346,101.8]]
    },
    {
      id: 'stelvio-gate-to-hill', name: 'Alpine Fork to Hill Gate', kind: 'connector', from: 'stelvio-gate', to: 'hill-gate',
      lengthMeters: 2800, landscape: 'Open foothills · gentle descent', profileBaseMeters: 101.8,
      mapPoints: [[712,178],[696,182],[680,198],[664,210],[648,222],[632,230],[616,242],[600,250],[584,258],[568,266],[560,265]], mapLabel: { x: 642, y: 210, text: 'To Hill Gate' },
      elevationProfile: [[0,101.8],[1250,96],[2800,100]]
    },
    {
      id: 'greenfell-climb', name: 'Greenfell Climb', kind: 'gpx-climb', from: 'hill-gate', to: 'hill-summit',
      lengthMeters: 6800, landscape: 'Virtual hill country · climb', profileBaseMeters: 100,
      source: 'Tuesday Hill Loop GPX profile', mapPoints: [[560,265],[520,248],[490,223],[470,190],[477,151],[510,119],[555,105]], mapLabel: { x: 486, y: 206, text: 'Greenfell Climb · 6.8 km' },
      climb: { name: 'Greenfell', category: 3, categoryStatus: 'provisional', ascentMeters: 315, startMeters: 0, summitMeters: 6800, lengthMeters: 6800 },
      elevationProfile: [[0,100],[6800,415]]
    },
    {
      id: 'greenfell-descent', name: 'Greenfell Descent', kind: 'gpx-descent', from: 'hill-summit', to: 'hill-gate',
      lengthMeters: 6994, landscape: 'Virtual hill country · descent', profileBaseMeters: 415,
      source: 'Tuesday Hill Loop GPX profile', mapPoints: [[555,105],[604,118],[638,149],[646,186],[625,221],[592,248],[560,265]], mapLabel: { x: 628, y: 230, text: 'Greenfell Descent' },
      elevationProfile: [[0,415],[6994,100]]
    },
    {
      id: 'stelvio-ai-climb', name: 'Stelvio AI · Passo dello Stelvio', kind: 'gpx-climb', from: 'stelvio-gate', to: 'stelvio-pass',
      lengthMeters: STELVIO.climbLengthMeters, geometryPoints: STELVIO_CLIMB_GEOMETRY, geometryPointSpacingMeters: 5, landscape: 'High Alps · Stelvio Pass', profileBaseMeters: STELVIO.virtualStartElevationMeters,
      source: `${STELVIO.source} elevation and turn profile`,
      mapPoints: STELVIO.climbMapPoints, mapLabel: { x: 775, y: 49, text: 'STELVIO AI · HC · 13.9 km' },
      climb: { name: 'Stelvio AI', category: 'HC', categoryStatus: 'provisional', ascentMeters: Math.round(STELVIO.virtualPassElevationMeters - STELVIO.virtualStartElevationMeters), startMeters: 0, summitMeters: STELVIO.climbLengthMeters, lengthMeters: STELVIO.climbLengthMeters, summitElevationMeters: STELVIO.virtualPassElevationMeters },
      elevationProfile: STELVIO.climbElevationProfile
    },
    {
      id: 'stelvio-ridge-continuation', name: 'Stelvio · Pass continuation', kind: 'gpx-descent', from: 'stelvio-pass', to: 'stelvio-ridge-end',
      lengthMeters: STELVIO.ridgeLengthMeters, geometryPoints: STELVIO_RIDGE_GEOMETRY, geometryPointSpacingMeters: 5, landscape: 'High Alps · descent to the valley', profileBaseMeters: STELVIO.virtualPassElevationMeters,
      source: `${STELVIO.source} descent profile`, mapPoints: STELVIO_RIDGE_MAP,
      mapLabel: { x: 777, y: 24, text: 'STELVIO DESCENT · 5.4 km' },
      elevationProfile: STELVIO.ridgeElevationProfile
    },
    {
      id: 'stelvio-valley-return', name: 'Stelvio Valley Ring Road', kind: 'gpx-descent', from: 'stelvio-ridge-end', to: 'track-alpine-junction',
      landscape: 'High Alps · valley ring road', profileBaseMeters: STELVIO.virtualEndElevationMeters,
      ...STELVIO_VALLEY_RETURN,
      mapPoints: [[747,79.1],[798,68],[850,65],[910,83],[930,120],[929,160],[912,194],[881.14,214.82]],
      mapLabel: { x: 907, y: 115, text: 'Stelvio Valley Ring Road' }
    },
    {
      id: 'sahara-dunes', name: 'Sahara Dunes', kind: 'sand', from: 'coast-start', to: 'coast-start',
      lengthMeters: 10000, landscape: 'Sahara · deep sand and dunes', profileBaseMeters: 0,
      geometryPoints: [[0,0],[-500,400],[-1300,1400],[-2200,2400],[-3200,2500],[-4000,1800],[-3800,900],[-3000,600],[-2100,400],[-1300,250],[-500,150],[0,0]],
      geometryPointSpacingMeters: 5, startApproach: false,
      mapPoints: [[100,410],[82,425],[57,439],[30,438],[12,420],[10,395],[25,380],[45,385],[65,395],[82,402],[100,410]],
      mapLabel: {x:910,y:415,text:'SAHARA · SAND'},
      // Flat-footed Hermite dune: peak slope is 1.5 × rise/run. At 10 m of
      // approach per metre of rise the riding profile, not only its secant, stays ≤15%.
      elevationProfile: [[0,0],[400,0],[700,30],[1000,0],[1440,0],[1800,36],[2160,0],[2450,0],[2900,45],[3350,0],[3700,0],[4000,30],[4300,0],[4740,0],[5100,36],[5460,0],[5750,0],[6200,45],[6650,0],[7000,0],[7300,30],[7600,0],[8040,0],[8400,36],[8760,0],[9200,0],[9500,30],[9800,0],[10000,0]]
    },
    {
      id: 'east-bay-to-pine-trailhead', name: 'East Bay to Pine Hollow', kind: 'connector', from: 'east-bay', to: 'pine-trailhead',
      lengthMeters: 2500, landscape: 'Coastal foothills · woodland approach', profileBaseMeters: 0,
      mapPoints: [[850,380],[866,360],[852,342],[838,330],[829,312],[810,300],[792,296],[770,290]], mapLabel: { x: 843, y: 326, text: 'North Cape Link' },
      elevationProfile: [[0,0],[500,0],[2000,30],[2250,25],[2500,30]]
    },
    {
      id: 'pine-trailhead-to-hill', name: 'Pine Hollow to Hill Connector', kind: 'connector', from: 'pine-trailhead', to: 'hill-gate',
      lengthMeters: 4800, landscape: 'Woodland foothills · rolling ascent', profileBaseMeters: 30,
      mapPoints: [[770,290],[735,305],[700,335],[665,330],[635,300],[600,300],[570,325],[550,350],[540,320],[560,265]], mapLabel: { x: 642, y: 326, text: 'Woodland Link' },
      elevationProfile: [[0,30],[1250,55],[1500,50],[3000,80],[3250,75],[4500,100],[4800,100]]
    },
    {
      id: 'pine-hollow-mtb', name: 'Pine Hollow MTB Loop', kind: 'trail', from: 'pine-trailhead', to: 'pine-trailhead',
      lengthMeters: 15000, landscape: 'North Cape forest · rocky singletrack, S-bends and steep switchback climbs', profileBaseMeters: 30,
      scenery: {
        forest: { spacingMinMeters: 9, spacingMaxMeters: 14, offsetMinMeters: 7, offsetMaxMeters: 13, scaleMin: 1, scaleMax: 1.45 },
        footbridges: [
          { at: 0.28, deckLengthMeters: 4.6, deckWidthMeters: 2.7, streamWidthMeters: 28, streamLengthMeters: 12, channelDepthMeters: 2.6, waterDropMeters: 0.72 },
          { at: 0.73, deckLengthMeters: 4.2, deckWidthMeters: 2.5, streamWidthMeters: 22, streamLengthMeters: 10, channelDepthMeters: 2.2, waterDropMeters: 0.62 }
        ],
        pond: { at: 0.53, side: 1, offsetMeters: 54, radiusAlongMeters: 48, radiusAcrossMeters: 30, basinDepthMeters: 6, waterDepthMeters: 1.1 },
        ravine: { from: 0.4, to: 0.7, wallStartMeters: 18, wallPeakMeters: 42, wallEndMeters: 118, wallFadeMeters: 185, wallHeightMeters: 24 }
      },
      mapPoints: pineHollowSwitchbackPoints(), mapLabel: { x: 812, y: 229, text: 'Pine Hollow MTB · 15 km' },
      elevationProfile: [[0,30],[600,45],[1100,68],[1500,112],[2000,155],[2400,116],[2900,80],[3500,120],[3900,165],[4350,215],[4800,166],[5300,120],[5900,155],[6400,215],[6800,246],[7300,194],[7800,150],[8400,194],[8800,238],[9300,193],[9800,153],[10400,185],[10900,235],[11400,194],[12000,150],[12500,126],[13100,168],[13500,210],[13900,162],[14400,102],[14800,54],...pineHollowFinishTaper()]
    },
    {
      id: 'hill-to-bay', name: 'Hill Return Road', kind: 'connector', from: 'hill-gate', to: 'bay-junction',
      lengthMeters: 3900, landscape: 'Green coastal valley', profileBaseMeters: 100,
      mapPoints: [[560,265],[515,285],[470,305],[425,315],[385,322],[355,330],[340,350]], mapLabel: { x: 420, y: 340, text: 'Hill Valley Return' },
      elevationProfile: [[0,100],[500,86],[1000,74],[1550,60],[2200,44],[2900,30],[3500,18],[3900,0]]
    },
    {
      id: 'bay-to-coast-start', name: 'Bay to Coast Start', kind: 'connector', from: 'bay-junction', to: 'coast-start',
      lengthMeters: 4100, landscape: 'Green coastal valley', profileBaseMeters: 0,
      mapPoints: [[340,350],[306,311],[265,300],[220,305],[175,320],[120,350],[100,410]], mapLabel: { x: 192, y: 300, text: 'Coast Return' },
      elevationProfile: [[0,0],[621,3],[1242,8],[1988,12],[2733,9],[3479,4],[4100,0]]
    },
    ...GPX_ROUTE_SEGMENTS,
    ...GPX_REGION_LINKS
  ],
  junctions: [
    {id:'border-grand-return-junction',name:'Grand Tour return split',branches:[{edge:'border-return-north-branch',side:'left',label:'Continue to Toscana',default:true},{edge:'border-grand-return-to-flanders',side:'right',label:'Grand Tour return to Flanders'}],reverseBranches:[{edge:'border-start-to-pienza-low',side:'left',label:'Return to Borderlands',default:true}]},
    {id:'flanders-grand-junction',name:'Flanders Ridge return split',branches:[{edge:'flanders-ridge-to-border-start',side:'left',label:'Continue to Borderlands',default:true}],reverseBranches:[{edge:'tuesday-flanders-to-border',side:'left',label:'Return toward Vlaanderen',default:true},{edge:'border-grand-return-to-flanders',side:'right',label:'Toscana return fork'}]},
    {id:'border-pienza-north-junction',name:'Borderlands northern fork',branches:[{edge:'border-pienza-common-north',side:'left',label:'Continue to Toscana',default:true}],reverseBranches:[{edge:'border-start-outbound-to-pienza',side:'left',label:'Borderlands outbound fork',default:true},{edge:'border-return-north-branch',side:'right',label:'Borderlands return fork'}]},
    {id:'border-pienza-south-junction',name:'Toscana southern fork',branches:[{edge:'border-pienza-entry-south',side:'left',label:'Pienza approach',default:true},{edge:'border-pienza-return-south',side:'right',label:'Pienza return fork'}],reverseBranches:[{edge:'border-pienza-common-tail',side:'left',label:'Continue to Borderlands',default:true}]},
    { id:'border-pienza-common-junction', name:'Toscana road junction', branches:[
      { edge:'border-pienza-common-tail', side:'left', label:'Continue to Pienza', default:true }
    ], reverseBranches:[
      { edge:'border-pienza-common-north', side:'left', label:'Return to Borderlands northern fork', default:true },
      { edge:'border-finish-to-pienza-low', side:'right', label:'Return to Borderlands finish' }
    ] },
    { id: 'coast-start', name: 'Coast start split', branches: [
      { edge: 'coast-west', side: 'left', label: 'Follow the coast to the bay', default: true },
      { edge: 'bay-to-coast-start', side: 'right', label: 'Return to the bay' }
    ], reverseBranches: [
      { edge: 'bay-to-coast-start', side: 'left', label: 'Ride toward the bay', default: true },
      { edge: 'coast-west', side: 'right', label: 'Follow the coast to the bay' }
    ] },
    { id: 'bay-junction', name: 'Bay split', branches: [
      { edge: 'coast-east', side: 'left', label: 'Continue along the coast', default: true },
      { edge: 'coast-to-track', side: 'right', label: 'Climb gently to the track' }
    ] },
    { id: 'east-bay', name: 'East Bay split', branches: [
      { edge: 'coast-east', side: 'left', label: 'Follow the bay road', default: true },
      { edge: 'east-bay-to-pine-trailhead', side: 'right', label: 'Turn inland toward Pine Hollow' }
    ] },
    { id: 'pine-trailhead', name: 'Pine Hollow trail split', branches: [
      { edge: 'pine-trailhead-to-hill', side: 'left', label: 'Continue toward the hill connector', default: true },
      { edge: 'pine-hollow-mtb', side: 'right', label: 'Turn onto the Pine Hollow MTB loop' }
    ], reverseBranches: [
      { edge: 'east-bay-to-pine-trailhead', side: 'left', label: 'Continue toward East Bay', default: true },
      { edge: 'pine-hollow-mtb', side: 'right', label: 'Turn onto the Pine Hollow MTB loop' }
    ] },
    { id: 'track-gate', name: 'Track split', branches: [
      { edge: 'track-loop', side: 'left', label: 'Ride the 1 km track', default: true },
      { edge: 'alpine-fork-to-track', side: 'right', label: 'Ride to Alpine Junction · 0.6 km' }
    ], reverseBranches: [
      { edge: 'alpine-fork-to-track', side: 'left', label: 'Return to Alpine Junction · Stelvio', default: true },
      { edge: 'track-loop', side: 'right', label: 'Ride the 1 km track' }
    ] },
    { id: 'track-alpine-junction', name: 'Stelvio turnoff', branches: [
      { edge: 'alpine-fork-to-track', side: 'left', label: 'Continue to Track Gate · 0.6 km', default: true },
      { edge: 'alpine-junction-to-stelvio-gate', side: 'right', label: 'Stelvio AI · HC · 2.3 km to climb', climb: { name: 'Stelvio AI', category: 'HC', ascentMeters: Math.round(STELVIO.virtualPassElevationMeters - STELVIO.virtualStartElevationMeters), lengthMeters: STELVIO.climbLengthMeters } }
    ], reverseBranches: [
      { edge: 'alpine-fork-to-track', side: 'left', label: 'Return to Track Gate · 0.6 km', default: true },
      { edge: 'coast-to-track', side: 'right', label: 'Return toward the bay' }
    ] },
    { id: 'hill-gate', name: 'Hill split', branches: [
      { edge: 'greenfell-climb', side: 'left', label: 'Climb Greenfell', default: true },
      { edge: 'hill-to-bay', side: 'right', label: 'Return toward the coast' }
    ], reverseBranches: [
      { edge: 'stelvio-gate-to-hill', side: 'left', label: 'Return toward the track', default: true },
      { edge: 'greenfell-climb', side: 'right', label: 'Climb Greenfell' }
    ] },
    { id: 'stelvio-gate', name: 'Alpine Fork', branches: [
      { edge: 'stelvio-gate-to-hill', side: 'left', label: 'Continue to Hill Gate', default: true },
      { edge: 'stelvio-ai-climb', side: 'right', label: 'Climb Stelvio AI · HC' }
    ], reverseBranches: [
      { edge: 'alpine-junction-to-stelvio-gate', side: 'left', label: 'Return toward Alpine Junction', default: true },
      { edge: 'stelvio-ai-climb', side: 'right', label: 'Descend Stelvio AI' }
    ] },
    { id: 'stelvio-ridge-end', name: 'Stelvio Valley', branches: [
      { edge: 'stelvio-valley-return', side: 'left', label: 'Continue on the valley ring road', default: true },
      { edge: 'stelvio-ridge-continuation', side: 'right', label: 'Return to the Stelvio Pass' }
    ], reverseBranches: [
      { edge: 'stelvio-ridge-continuation', side: 'left', label: 'Return to the Stelvio Pass', default: true }
    ] },
    { id: 'bay-junction', reverseBranches: [
      { edge: 'coast-west', side: 'left', label: 'Return to the west coast', default: true },
      { edge: 'hill-to-bay', side: 'right', label: 'Climb back toward the hills' }
    ] },
    { id: 'east-bay', reverseBranches: [
      { edge: 'coast-east', side: 'left', label: 'Follow the bay road', default: true },
      { edge: 'east-bay-to-pine-trailhead', side: 'right', label: 'Turn inland toward Pine Hollow' }
    ] },
  ]
};

addNativeValleyGraph(WORLD_MAP_GRAPH);
addNativeLeckhamptonGraph(WORLD_MAP_GRAPH);
addNativeMountainDeathGraph(WORLD_MAP_GRAPH);
WORLD_MAP_GRAPH.nodes.push(...SCENIC_LOOP_GRAPH.nodes,...expeditionNodes);
WORLD_MAP_GRAPH.segments.push(...SCENIC_LOOP_GRAPH.segments);
WORLD_MAP_GRAPH.segments=applyLeckSnowridgeProfile(WORLD_MAP_GRAPH).segments;
WORLD_MAP_GRAPH.segments.push(...expeditionAccessRoads,...expeditionSegments);
for(const junction of SCENIC_LOOP_GRAPH.junctions){
  const existing=WORLD_MAP_GRAPH.junctions.find(item=>item.id===junction.id);
  if(existing)Object.assign(existing,junction);else WORLD_MAP_GRAPH.junctions.push(junction);
}
for(const junction of expeditionJunctions){
  const existing=WORLD_MAP_GRAPH.junctions.find(item=>item.id===junction.id);
  if(existing)Object.assign(existing,junction);
  else WORLD_MAP_GRAPH.junctions.push(junction);
}
addHerriotGraph(WORLD_MAP_GRAPH);
addFlandersNetworkGraph(WORLD_MAP_GRAPH);
const ventouxWorld=installVentouxWorld(WORLD_MAP_GRAPH);
export const VENTOUX_WORLD_CIRCUITS=ventouxWorld.circuits;
export const VENTOUX_WORLD_TRIALS=ventouxWorld.trials;
export const VENTOUX_WORLD_OFFSET=ventouxWorld.offset;
const albulaWorld=installAlbulaWorld(WORLD_MAP_GRAPH);
Object.assign(WORLD_MAP_GRAPH,albulaWorld.graph);
export const ALBULA_WORLD_CIRCUITS=albulaWorld.circuits;
export const ALBULA_WORLD_TRIALS=albulaWorld.trials;
export const ALBULA_WORLD_OFFSET=albulaWorld.offset;

// The launcher mounts only the requested expedition scenery and its roads.
// Remove the corresponding unused fork nodes and junction references too: the
// route runtime deliberately rejects graphs containing isolated nodes.
export function selectWorldExpeditionGraph(graph, expeditionIds) {
  const segments = graph.segments.filter(segment =>
    (!segment.expedition || expeditionIds.has(segment.id)) &&
    (!segment.expeditionAccess || expeditionIds.has(segment.id.replace(/-access$/, ''))));
  const keptRoads = new Set(segments.map(segment => segment.id));
  const connected = new Set(segments.flatMap(segment => [segment.from, segment.to]));
  const removedForks = new Set(graph.segments.filter(segment => segment.expedition && !keptRoads.has(segment.id))
    .flatMap(segment => [segment.from, segment.to]).filter(id => !connected.has(id)));
  const nodes = graph.nodes.filter(node => !removedForks.has(node.id));
  const junctions = graph.junctions.filter(junction => !removedForks.has(junction.id)).map(junction => {
    const result = {...junction};
    for (const key of ['branches', 'reverseBranches']) {
      if (junction[key]) result[key] = junction[key].filter(branch => keptRoads.has(branch.edge));
    }
    return result;
  });
  return {...graph, nodes, segments, junctions};
}

const ROUTE_STYLE = {
  coast: { color: '#e87850', width: 9, dash: '' },
  connector: { color: '#6f8b58', width: 7, dash: '12 8' },
  wind: { color: '#4589a2', width: 8, dash: '' },
  sand: { color: '#c4954f', width: 7, dash: '5 5' },
  track: { color: '#bd6553', width: 8, dash: '' },
  'gpx-climb': { color: '#c09343', width: 9, dash: '' },
  'gpx-descent': { color: '#7d8a54', width: 8, dash: '' },
  'gpx-route': { color: '#6b61a8', width: 7, dash: '' },
  'gpx-connector': { color: '#bb725d', width: 6, dash: '7 5' },
  'rail-route': { color: '#ad4134', width: 3, dash: '4 2' },
  trail: { color: '#73533a', width: 4, dash: '2 6' }
};

export function renderWorldMapPreview() {
  return renderWorldAtlas('coast-start');
}

const WORLD_MAP_STARTS = [
 ...HERRIOT_NODES.filter(n=>n.id==='herriot-darrowby'||n.id==='herriot-hawes').map(n=>({id:n.id,label:n.name+' · Herriot Country',x:n.x,y:n.y,note:'Virtueel Yorkshire-netwerk met gedeelde wegen en passen.'})),
 ...ventouxWorld.starts,
 ...albulaWorld.starts,
 ...SCENIC_LOOPS.map(s=>{const n=SCENIC_LOOP_GRAPH.nodes.find(n=>n.id==='scenicloop-'+s.id+'-n3');return {id:n.id,label:s.name,x:n.x,y:n.y,note:s.description};}),
 ...DEATH_NODES.filter(n=>n.id==='mountain-death-a').map(n=>({id:n.id,label:n.name,x:n.x,y:n.y,note:'Original RGT virtual spiral, 11 increasingly short steep ramps and track access.'})),
 ...LECK_NODES.filter(n=>n.id==='leckhampton-a').map(n=>({id:n.id,label:n.name,x:n.x,y:n.y,note:'Measured original Leckhampton loop; connected through Alpine Valley.'})),
  ...VALLEY_NODES.filter(n=>n.id==='alpine-valley-a').map(n=>({id:n.id,label:n.name,x:n.x,y:n.y,note:'Original Alpine Valley loop, connected via Greenfell country roads.'})),
  { id: 'coast-start', label: 'Coast Start', x: 100, y: 410, note: 'Sea-level coast road, coves and gentle headlands.' },
  { id: 'bay-junction', label: 'Bay Junction', x: 340, y: 350, note: 'Choose the quiet bay road or climb toward the athletics track.' },
  { id: 'pine-trailhead', label: 'Pine Hollow MTB', x: 770, y: 290, note: 'Start from the paved East Bay link or here at the trailhead. Ride 15 km of rocky forest singletrack, S-bends and short climbs; the loop returns to this junction.' },
  { id: 'track-gate', label: 'Track Gate', x: 860, y: 170, note: 'A level 1 km oval at 100 m elevation, with a connector to the hills.' },
  { id: 'track-alpine-junction', label: 'Alpine Junction · Stelvio', x: 881.14, y: 214.82, note: 'At this signposted split, take the right branch for the Stelvio AI: 2.3 km to the Alpine Fork, then a 13.9 km HC climb to the 1,274 m virtual pass. Left returns to the track.' },
  { id: 'hill-gate', label: 'Hill Gate', x: 560, y: 265, note: 'Greenfell Peaks sit north of Hill Gate. Start the 6.8 km Greenfell climb here, or continue toward the Alpine Fork and Stelvio.' },
  { id: 'stelvio-gate', label: 'Alpine Fork · Stelvio', x: STELVIO_START[0], y: STELVIO_START[1], note: 'Start on the Stelvio approach. The HC climb reaches the virtual pass after 13.9 km; continue over the pass or turn around to descend.' },
  { id: 'stelvio-pass', label: 'Stelvio Pass', x: STELVIO_PASS[0], y: STELVIO_PASS[1], note: `Start at the virtual ${Math.round(STELVIO.virtualPassElevationMeters).toLocaleString('en-US')} m pass and choose reverse to descend the Stelvio AI climb.` },
  { id: 'stelvio-ridge-end', label: 'Stelvio Valley · 827 m', x: STELVIO_EXIT[0], y: STELVIO_EXIT[1], note: 'Start at the end of the GPX descent. Choose reverse to ride the 5.4 km descent profile back toward the pass; turn around at any time.' },
  ...GPX_WORLD_NODES.filter(node=>['pienza-finish','pienza-start'].includes(node.id)).map(node=>({id:node.id,label:node.id==='pienza-finish'?'Pienza · start/finish':'Pienza · high gateway',x:node.x,y:node.y,note:node.id==='pienza-finish'?'Start and finish of the authored virtual Pienza loop with La Balza and La Rampa.':'High gateway to the shared virtual world. This is not the Pienza lap start.'})),
  ...WORLD_GPX_ROUTES.filter(route=>route.id!=='pienza').map(route => { const node = GPX_WORLD_NODES.find(item => item.id === `${route.id.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}-start`); return { id: node.id, label: route.title, x: node.x, y: node.y, note: `${route.title}: ${(route.lengthMeters / 1000).toFixed(1)} km recorded GPX with ${route.ascentMeters} m raw ascent plus ${(route.closingLengthMeters / 1000).toFixed(1)} km clearly marked synthetic loop closure.` }; })
];

export function renderWorldAtlas(selectedStart = 'coast-start',graph=WORLD_MAP_GRAPH,startOptions=WORLD_MAP_STARTS) {
  const roadLabels = {
    'coast-west': 'West Coast Road', 'coast-east': 'East Coast Road',
    'coast-to-track': 'Bay to Alpine Junction', 'alpine-fork-to-track': 'Alpine Junction to Track Gate', 'track-loop': '1 km Track',
    'alpine-junction-to-stelvio-gate': 'Alpine Fork · Stelvio', 'stelvio-gate-to-hill': 'Alpine Fork to Hill Gate',
    'stelvio-ai-climb': 'Stelvio AI · HC', 'stelvio-ridge-continuation': 'Stelvio descent · 5.4 km', 'stelvio-valley-return': 'Stelvio valley ring road',
    'greenfell-climb': 'Greenfell Climb', 'greenfell-descent': 'Greenfell Descent',
    ...Object.fromEntries(GPX_ROUTE_SEGMENTS.map(segment => [segment.id, segment.name])),
    'east-bay-to-pine-trailhead': 'North Cape Link', 'pine-trailhead-to-hill': 'Woodland Link',
    'pine-hollow-mtb': 'Pine Hollow MTB', 'hill-to-bay': 'Hill Valley Return', 'bay-to-coast-start': 'Coast Return'
  };
  const roads = graph.segments.map(segment => {
    const points = segment.mapPoints.map(point => point.join(',')).join(' ');
    const fallbackLabel = { x: segment.mapPoints[Math.floor(segment.mapPoints.length / 2)][0], y: segment.mapPoints[Math.floor(segment.mapPoints.length / 2)][1] - 13, text: roadLabels[segment.id] || segment.name };
    const label = segment.hillRoundaboutPhysical || segment.scenicLoop || segment.mountainCatalogueManaged || segment.kind === 'gpx-connector' ? null : segment.mapLabel || fallbackLabel;
    const labelMarkup = label ? `<text class="atlas-road-label" x="${label.x}" y="${label.y}">${label.text}</text>` : '';
    if(segment.kind==='rail-route')return `<polyline class="atlas-rail" data-world-segment="${segment.id}" points="${points}"/>`;
    return `<polyline class="atlas-road-underlay" points="${points}"/><polyline class="atlas-road ${segment.kind}" data-world-segment="${segment.id}" points="${points}"/>${labelMarkup}`;
  }).join('');
  // Only label the selected marker: the separate start list supplies the full
  // overview, while the map remains legible where several Alpine starts meet.
  const starts = startOptions.map(point => {
    const anchorRight = point.x > 810;
    const labelX = anchorRight ? -13 : 13;
    const labelAnchor = anchorRight ? 'end' : 'start';
    return `<g class="atlas-start ${point.id === selectedStart ? 'active' : ''}" role="button" tabindex="0" aria-label="Start at ${point.label}" aria-pressed="${point.id === selectedStart}" data-world-start="${point.id}" transform="translate(${point.x} ${point.y})"><circle class="atlas-start-hit" r="16"/><circle class="atlas-start-halo" r="9"/><circle class="atlas-start-dot" r="5"/><text x="${labelX}" y="-13" text-anchor="${labelAnchor}" aria-hidden="true">${point.label}</text></g>`;
  }).join('');
  const scenicLabels=SCENIC_LOOPS.map(r=>'<text class="atlas-gpx-region-label" x="'+r.atlasX+'" y="'+r.atlasZ+'" text-anchor="middle">'+r.name+'</text>').join('');
  const regions = WORLD_GPX_ROUTES.map(route => {
    const name = route.id === 'leuvenCity' ? 'LEUVEN · BOCHTEN & KORTE KLIMMEN' : route.id === 'tuesdayFlanders' ? 'VLAANDERENS MOOISTE' : route.id === 'tuesdayBorder' ? 'BORDERLANDS · EPISCHE GRENSRIT' : 'PIENZA · TOSCAANSE HEUVELS';
    return `<text class="atlas-gpx-region-label" x="${route.mapRegionLabelPosition[0]}" y="${route.mapRegionLabelPosition[1]}" text-anchor="middle">${name}</text>`;
  }).join('');
  const landPath = 'M0 -310H1580V790C1540 784 1500 798 1460 789C1420 780 1380 800 1345 786C1300 777 1255 788 1215 761C1165 732 1115 702 1070 665C1024 638 978 626 950 600C931 578 924 540 914 496C904 474 885 462 861 467C828 473 788 458 750 464C710 470 674 456 636 462C598 468 566 455 528 461C490 468 455 454 418 461C380 468 348 454 310 461C272 468 238 455 200 462C161 469 126 456 88 464C55 470 27 463 0 470Z';
  const coastPath = 'M1580 790C1540 784 1500 798 1460 789C1420 780 1380 800 1345 786C1300 777 1255 788 1215 761C1165 732 1115 702 1070 665C1024 638 978 626 950 600C931 578 924 540 914 496C904 474 885 462 861 467C828 473 788 458 750 464C710 470 674 456 636 462C598 468 566 455 528 461C490 468 455 454 418 461C380 468 348 454 310 461C272 468 238 455 200 462C161 469 126 456 88 464C55 470 27 463 0 470';
  return `<svg class="world-atlas" viewBox="0 -310 1580 1130" role="group" aria-label="One connected cycling world with coastal, mountain and four GPX route regions">
    <defs>
      <linearGradient id="atlas-sea" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#95c4c5"/><stop offset="1" stop-color="#bad8d2"/></linearGradient>
      <linearGradient id="atlas-terrain" x1="0" y1="1" x2=".8" y2="0"><stop stop-color="#e7e3cb"/><stop offset=".5" stop-color="#d5ddc5"/><stop offset="1" stop-color="#b4c4ae"/></linearGradient>
      <radialGradient id="atlas-relief"><stop stop-color="#9ba997" stop-opacity=".8"/><stop offset=".55" stop-color="#b9c3ad" stop-opacity=".55"/><stop offset="1" stop-color="#d7dfc9" stop-opacity="0"/></radialGradient>
      <pattern id="atlas-grain" width="42" height="42" patternUnits="userSpaceOnUse"><circle cx="7" cy="11" r=".8" fill="#708d75" opacity=".2"/><circle cx="28" cy="31" r=".65" fill="#708d75" opacity=".18"/><circle cx="38" cy="5" r=".6" fill="#708d75" opacity=".14"/></pattern>
      <clipPath id="atlas-land-clip"><path d="${landPath}"/></clipPath>
    </defs>
    <rect y="-310" width="1580" height="1130" fill="url(#atlas-sea)"/>
    <path d="${landPath}" fill="url(#atlas-terrain)" stroke="#8fae9c" stroke-width="2"/>
    <g clip-path="url(#atlas-land-clip)" pointer-events="none">
      <ellipse cx="535" cy="115" rx="240" ry="156" fill="url(#atlas-relief)"/>
      <ellipse cx="754" cy="118" rx="170" ry="125" fill="url(#atlas-relief)"/>
      <ellipse cx="995" cy="180" rx="190" ry="135" fill="url(#atlas-relief)"/>
      <ellipse cx="1206" cy="360" rx="210" ry="180" fill="url(#atlas-relief)"/>
      <ellipse cx="1166" cy="540" rx="230" ry="150" fill="url(#atlas-relief)"/>
      <ellipse cx="1378" cy="330" rx="215" ry="175" fill="url(#atlas-relief)"/>
      <path d="M80 40C179 6 287 47 326 112S269 213 194 237 55 219 0 171V31Z M625 207C708 164 810 194 887 245S922 333 865 361 746 338 685 320 568 248 625 207Z M930 90C1005 60 1064 78 1103 115S1154 167 1206 137 1320 93 1400 122 1470 149 1500 132V216C1439 250 1394 233 1343 254S1244 267 1191 244 1092 228 1047 180 1017 119 1030 90Z" fill="#5f8b72" opacity=".13"/>
      <rect y="-310" width="1580" height="1130" fill="url(#atlas-grain)"/>
      <g fill="none" stroke="#819881" stroke-width="1" opacity=".38">
        <path d="M306 121C325 38 430 9 529 23S699 53 717 115 651 217 551 211 381 235 329 185 303 137 306 121Z"/>
        <path d="M329 120C346 53 432 31 522 44S675 68 691 118 633 197 546 191 399 214 351 172 325 134 329 120Z"/>
        <path d="M356 121C372 69 441 51 515 64S647 82 661 121 615 178 540 172 416 193 376 159 353 132 356 121Z"/>
        <path d="M383 122C399 84 451 72 510 83S618 98 630 123 595 158 535 153 433 172 401 147 380 130 383 122Z"/>
        <path d="M410 121C423 98 460 92 505 101S589 112 598 125 577 139 531 135 451 152 426 137 407 126 410 121Z"/>
        <path d="M650 64C692 28 753 24 810 42S892 88 879 135 816 179 771 166 697 173 668 142 622 88 650 64Z"/>
        <path d="M672 76C703 49 751 45 796 59S857 94 848 127 804 156 770 146 716 151 692 129 652 94 672 76Z"/>
        <path d="M695 88C717 69 750 66 781 76S826 102 817 120 790 136 768 130 729 132 713 117 680 100 695 88Z"/>
        <path d="M915 116C968 75 1026 82 1068 111S1138 153 1192 123 1301 88 1390 123 1450 145 1490 126"/>
        <path d="M916 143C973 105 1027 109 1069 138S1135 178 1190 151 1304 116 1392 150 1451 171 1492 151"/>
        <path d="M920 172C976 137 1028 138 1072 165S1137 204 1191 179 1305 147 1390 179 1450 198 1490 179"/>
        <path d="M930 352C985 321 1039 329 1082 354S1150 390 1204 365 1314 339 1390 373 1450 395 1492 373"/>
        <path d="M932 384C988 352 1041 359 1085 386S1152 420 1207 396 1315 370 1392 405 1451 426 1494 406"/>
        <path d="M948 514C1002 485 1057 493 1100 518S1167 550 1219 528 1325 501 1394 535 1450 557 1492 536"/>
      </g>
    </g>
    <path d="${coastPath}" fill="none" stroke="#eee8cc" stroke-width="5" opacity=".85" pointer-events="none"/>
    <g class="atlas-region-labels" pointer-events="none"><text x="62" y="318">WESTERN BAY</text><text x="446" y="67">GREENFELL PEAKS</text><text x="745" y="205">NORTH CAPE</text><text x="755" y="491">TIDELINE SEA</text><text x="1350" y="605">EASTERN LOWLANDS</text>${regions}${scenicLabels}</g>
    ${roads}${starts}
    <g class="atlas-compass" transform="translate(1545 38)" aria-hidden="true" pointer-events="none"><circle r="18"/><path d="M0 -12L-4 4 0 1 4 4Z"/><text y="-22" text-anchor="middle">N</text></g>
  </svg>`;
}

export const WORLD_MAP_START_OPTIONS = WORLD_MAP_STARTS;

export function resolveJunctionBranch(junctionId, { insideDecisionStrip = false, cadenceStoppedMs = 0 } = {}) {
  const junction = WORLD_MAP_GRAPH.junctions.find(item => item.id === junctionId);
  if (!junction) return null;
  const diverted = insideDecisionStrip && cadenceStoppedMs >= WORLD_MAP_GRAPH.junctionControl.pauseDurationMs;
  return junction.branches.find(branch => branch.side === (diverted
    ? WORLD_MAP_GRAPH.junctionControl.cadencePauseSide
    : WORLD_MAP_GRAPH.junctionControl.defaultSide)) || null;
}
