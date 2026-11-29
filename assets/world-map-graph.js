import { STELVIO_ROUTE_DATA as STELVIO } from './stelvio-route-data.js?v=1';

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
    { id: 'stelvio-ridge-end', name: `Stelvio valley · ${Math.round(STELVIO.virtualEndElevationMeters)} m`, kind: 'junction', x: STELVIO_EXIT[0], y: STELVIO_EXIT[1], elevationMeters: STELVIO.virtualEndElevationMeters, worldOffsetFrom: 'stelvio-pass', worldOffset: STELVIO_RIDGE_GEOMETRY.at(-1) }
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
      lengthMeters: 10900, landscape: 'High Alps · valley ring road', profileBaseMeters: STELVIO.virtualEndElevationMeters,
      geometryPoints: [[0,0],[450,70],[950,350],[1350,950],[1500,1800],[1500,2700],[1350,3500],[950,4250],[300,4800],[-900,5150],[-2400,5200],[-3600,5150],[-4469.290774891808,5086.96282561268]],
      geometryPointSpacingMeters: 5,
      mapPoints: [[747,79.1],[798,68],[850,65],[910,83],[930,120],[929,160],[912,194],[881.14,214.82]],
      mapLabel: { x: 907, y: 115, text: 'Stelvio Valley Ring Road' },
      elevationProfile: [[0,STELVIO.virtualEndElevationMeters],[1400,730],[2800,630],[4200,530],[5600,410],[7000,300],[8500,180],[10900,101]]
    },
    {
      id: 'sahara-dunes', name: 'Sahara Dunes', kind: 'sand', from: 'coast-start', to: 'coast-start',
      lengthMeters: 10000, landscape: 'Sahara · deep sand and dunes', profileBaseMeters: 0,
      geometryPoints: [[0,0],[-500,400],[-1300,1400],[-2200,2400],[-3200,2500],[-4000,1800],[-3800,900],[-3000,600],[-2100,400],[-1300,250],[-500,150],[0,0]],
      geometryPointSpacingMeters: 5, startApproach: false,
      mapPoints: [[100,410],[82,425],[57,439],[30,438],[12,420],[10,395],[25,380],[45,385],[65,395],[82,402],[100,410]],
      mapLabel: {x:910,y:415,text:'SAHARA · SAND'},
      elevationProfile: [[0,0],[400,0],[700,30],[1000,0],[1500,0],[1800,36],[2100,0],[2600,0],[2900,45],[3200,0],[3700,0],[4000,30],[4300,0],[4800,0],[5100,36],[5400,0],[5900,0],[6200,45],[6500,0],[7000,0],[7300,30],[7600,0],[8100,0],[8400,36],[8700,0],[9200,0],[9500,30],[9800,0],[10000,0]]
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
      elevationProfile: [[0,30],[600,45],[1100,68],[1500,112],[2000,155],[2400,116],[2900,80],[3500,120],[3900,165],[4350,215],[4800,166],[5300,120],[5900,155],[6400,215],[6800,246],[7300,194],[7800,150],[8400,194],[8800,238],[9300,193],[9800,153],[10400,185],[10900,235],[11400,194],[12000,150],[12500,126],[13100,168],[13500,210],[13900,162],[14400,102],[14800,54],[15000,30]]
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
    }
  ],
  junctions: [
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

const ROUTE_STYLE = {
  coast: { color: '#e87850', width: 9, dash: '' },
  connector: { color: '#6f8b58', width: 7, dash: '12 8' },
  wind: { color: '#4589a2', width: 8, dash: '' },
  sand: { color: '#c4954f', width: 7, dash: '5 5' },
  track: { color: '#bd6553', width: 8, dash: '' },
  'gpx-climb': { color: '#c09343', width: 9, dash: '' },
  'gpx-descent': { color: '#7d8a54', width: 8, dash: '' },
  trail: { color: '#73533a', width: 4, dash: '2 6' }
};

export function renderWorldMapPreview() {
  return renderWorldAtlas('coast-start');
}

const WORLD_MAP_STARTS = [
  { id: 'coast-start', label: 'Coast Start', x: 100, y: 410, note: 'Sea-level coast road, coves and gentle headlands.' },
  { id: 'bay-junction', label: 'Bay Junction', x: 340, y: 350, note: 'Choose the quiet bay road or climb toward the athletics track.' },
  { id: 'pine-trailhead', label: 'Pine Hollow MTB', x: 770, y: 290, note: 'Start from the paved East Bay link or here at the trailhead. Ride 15 km of rocky forest singletrack, S-bends and short climbs; the loop returns to this junction.' },
  { id: 'track-gate', label: 'Track Gate', x: 860, y: 170, note: 'A level 1 km oval at 100 m elevation, with a connector to the hills.' },
  { id: 'track-alpine-junction', label: 'Alpine Junction · Stelvio', x: 881.14, y: 214.82, note: 'At this signposted split, take the right branch for the Stelvio AI: 2.3 km to the Alpine Fork, then a 13.9 km HC climb to the 1,274 m virtual pass. Left returns to the track.' },
  { id: 'hill-gate', label: 'Hill Gate', x: 560, y: 265, note: 'Greenfell Peaks sit north of Hill Gate. Start the 6.8 km Greenfell climb here, or continue toward the Alpine Fork and Stelvio.' },
  { id: 'stelvio-gate', label: 'Alpine Fork · Stelvio', x: STELVIO_START[0], y: STELVIO_START[1], note: 'Start on the Stelvio approach. The HC climb reaches the virtual pass after 13.9 km; continue over the pass or turn around to descend.' },
  { id: 'stelvio-pass', label: 'Stelvio Pass', x: STELVIO_PASS[0], y: STELVIO_PASS[1], note: `Start at the virtual ${Math.round(STELVIO.virtualPassElevationMeters).toLocaleString('en-US')} m pass and choose reverse to descend the Stelvio AI climb.` },
  { id: 'stelvio-ridge-end', label: 'Stelvio Valley · 827 m', x: STELVIO_EXIT[0], y: STELVIO_EXIT[1], note: 'Start at the end of the GPX descent. Choose reverse to ride the 5.4 km descent profile back toward the pass; turn around at any time.' }
];

export function renderWorldAtlas(selectedStart = 'coast-start') {
  const roadLabels = {
    'coast-west': 'West Coast Road', 'coast-east': 'East Coast Road',
    'coast-to-track': 'Bay to Alpine Junction', 'alpine-fork-to-track': 'Alpine Junction to Track Gate', 'track-loop': '1 km Track',
    'alpine-junction-to-stelvio-gate': 'Alpine Fork · Stelvio', 'stelvio-gate-to-hill': 'Alpine Fork to Hill Gate',
    'stelvio-ai-climb': 'Stelvio AI · HC', 'stelvio-ridge-continuation': 'Stelvio descent · 5.4 km', 'stelvio-valley-return': 'Stelvio valley ring road',
    'greenfell-climb': 'Greenfell Climb', 'greenfell-descent': 'Greenfell Descent',
    'east-bay-to-pine-trailhead': 'North Cape Link', 'pine-trailhead-to-hill': 'Woodland Link',
    'pine-hollow-mtb': 'Pine Hollow MTB', 'hill-to-bay': 'Hill Valley Return', 'bay-to-coast-start': 'Coast Return'
  };
  const roads = WORLD_MAP_GRAPH.segments.map(segment => {
    const points = segment.mapPoints.map(point => point.join(',')).join(' ');
    const label = segment.mapLabel || { x: segment.mapPoints[Math.floor(segment.mapPoints.length / 2)][0], y: segment.mapPoints[Math.floor(segment.mapPoints.length / 2)][1] - 13, text: roadLabels[segment.id] || segment.name };
    return `<polyline class="atlas-road-underlay" points="${points}"/><polyline class="atlas-road ${segment.kind}" data-world-segment="${segment.id}" points="${points}"/><text class="atlas-road-label" x="${label.x}" y="${label.y}">${label.text}</text>`;
  }).join('');
  // Only label the selected marker: the separate start list supplies the full
  // overview, while the map remains legible where several Alpine starts meet.
  const starts = WORLD_MAP_STARTS.map(point => {
    const anchorRight = point.x > 810;
    const labelX = anchorRight ? -13 : 13;
    const labelAnchor = anchorRight ? 'end' : 'start';
    return `<g class="atlas-start ${point.id === selectedStart ? 'active' : ''}" role="button" tabindex="0" aria-label="Start at ${point.label}" aria-pressed="${point.id === selectedStart}" data-world-start="${point.id}" transform="translate(${point.x} ${point.y})"><circle class="atlas-start-hit" r="16"/><circle class="atlas-start-halo" r="9"/><circle class="atlas-start-dot" r="5"/><text x="${labelX}" y="-13" text-anchor="${labelAnchor}" aria-hidden="true">${point.label}</text></g>`;
  }).join('');
  return `<svg class="world-atlas" viewBox="0 0 950 510" role="group" aria-label="Fictional coastal cycling region with selectable start points and connected routes">
    <defs>
      <linearGradient id="atlas-sea" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#95c4c5"/><stop offset="1" stop-color="#bad8d2"/></linearGradient>
      <linearGradient id="atlas-terrain" x1="0" y1="1" x2=".8" y2="0"><stop stop-color="#e7e3cb"/><stop offset=".5" stop-color="#d5ddc5"/><stop offset="1" stop-color="#b4c4ae"/></linearGradient>
      <radialGradient id="atlas-relief"><stop stop-color="#9ba997" stop-opacity=".8"/><stop offset=".55" stop-color="#b9c3ad" stop-opacity=".55"/><stop offset="1" stop-color="#d7dfc9" stop-opacity="0"/></radialGradient>
      <pattern id="atlas-grain" width="42" height="42" patternUnits="userSpaceOnUse"><circle cx="7" cy="11" r=".8" fill="#708d75" opacity=".2"/><circle cx="28" cy="31" r=".65" fill="#708d75" opacity=".18"/><circle cx="38" cy="5" r=".6" fill="#708d75" opacity=".14"/></pattern>
      <clipPath id="atlas-land-clip"><path d="M0 0H950V454C894 458 870 445 828 451C785 457 745 451 704 457C664 463 636 454 597 459C552 465 513 459 476 465C438 470 408 459 365 464C320 469 280 456 239 465C198 474 159 464 120 470C79 476 43 467 0 475Z"/></clipPath>
    </defs>
    <rect width="950" height="510" fill="url(#atlas-sea)"/>
    <path d="M0 0H950V454C894 458 870 445 828 451C785 457 745 451 704 457C664 463 636 454 597 459C552 465 513 459 476 465C438 470 408 459 365 464C320 469 280 456 239 465C198 474 159 464 120 470C79 476 43 467 0 475Z" fill="url(#atlas-terrain)" stroke="#8fae9c" stroke-width="2"/>
    <g clip-path="url(#atlas-land-clip)" pointer-events="none">
      <ellipse cx="535" cy="115" rx="240" ry="156" fill="url(#atlas-relief)"/>
      <ellipse cx="754" cy="118" rx="170" ry="125" fill="url(#atlas-relief)"/>
      <path d="M80 40C179 6 287 47 326 112S269 213 194 237 55 219 0 171V31Z M625 207C708 164 810 194 887 245S922 333 865 361 746 338 685 320 568 248 625 207Z" fill="#5f8b72" opacity=".16"/>
      <rect width="950" height="510" fill="url(#atlas-grain)"/>
      <g fill="none" stroke="#819881" stroke-width="1" opacity=".38">
        <path d="M306 121C325 38 430 9 529 23S699 53 717 115 651 217 551 211 381 235 329 185 303 137 306 121Z"/>
        <path d="M329 120C346 53 432 31 522 44S675 68 691 118 633 197 546 191 399 214 351 172 325 134 329 120Z"/>
        <path d="M356 121C372 69 441 51 515 64S647 82 661 121 615 178 540 172 416 193 376 159 353 132 356 121Z"/>
        <path d="M383 122C399 84 451 72 510 83S618 98 630 123 595 158 535 153 433 172 401 147 380 130 383 122Z"/>
        <path d="M410 121C423 98 460 92 505 101S589 112 598 125 577 139 531 135 451 152 426 137 407 126 410 121Z"/>
        <path d="M650 64C692 28 753 24 810 42S892 88 879 135 816 179 771 166 697 173 668 142 622 88 650 64Z"/>
        <path d="M672 76C703 49 751 45 796 59S857 94 848 127 804 156 770 146 716 151 692 129 652 94 672 76Z"/>
        <path d="M695 88C717 69 750 66 781 76S826 102 817 120 790 136 768 130 729 132 713 117 680 100 695 88Z"/>
      </g>
    </g>
    <path d="M0 475C43 467 79 476 120 470C159 464 198 474 239 465C280 456 320 469 365 464C408 459 438 470 476 465C513 459 552 465 597 459C636 454 664 463 704 457C745 451 785 457 828 451C870 445 894 458 950 454" fill="none" stroke="#eee8cc" stroke-width="5" opacity=".85" pointer-events="none"/>
    <g class="atlas-region-labels" pointer-events="none"><text x="62" y="318">WESTERN BAY</text><text x="446" y="67">GREENFELL PEAKS</text><text x="745" y="205">NORTH CAPE</text><text x="755" y="491">TIDELINE SEA</text></g>
    ${roads}${starts}
    <g class="atlas-compass" transform="translate(912 36)" aria-hidden="true" pointer-events="none"><circle r="18"/><path d="M0 -12L-4 4 0 1 4 4Z"/><text y="-22" text-anchor="middle">N</text></g>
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
