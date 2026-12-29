import {shapeSnowridgeEastCrown} from './snowridge-east-crown.mjs?v=1';
import {shapeAzureBridge,shapeCrownBridge} from './azure-bridge-approach.mjs?v=2';
import {applyLeckSnowridgeGeometry} from './leck-snowridge-fork.mjs?v=1';
import {fanTangent} from './world-junctions.js?v=13';
import {shapeWorldConnectorCurves} from './world-connector-curves.js?v=3';
import {roundAuthoredWorldBends} from './world-authored-bend-rounding.mjs?v=1';

// Production ride/mesh audit, metres along the original recording. Only these
// measured GPS stair-steps receive virtual height samples; never edit GPX data.
const GPS_STEP_ZONES = Object.freeze({
  'tuesday-border-route': [[6965,7004],[7518,7532],[8898,8904],[11110,11117],
    [24606,24648],[25159,25200],[26539,26547],[28755,28764],[29318,29365]],
  'leuven-city-route': [[4909,4951],[9637,9645],[9899,9964]],
  'tuesday-flanders-route': [[8793,8816],[17625,17648]]
});
function rideHeightProfile(segment){
  const source=segment.elevationProfile,zones=GPS_STEP_ZONES[segment.id];
  if(!zones||segment.kind!=='gpx-route'||!source?.length)return source;
  const original=d=>{let lo=0,hi=source.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(source[m][0]>d)hi=m;else lo=m;}
    const [a,y]=source[lo],[b,z]=source[hi];return y+(z-y)*Math.max(0,Math.min(1,(d-a)/(b-a||1)));};
  const fade=35,head=20,inZone=m=>zones.reduce((k,[lo,hi])=>Math.max(k,Math.max(0,Math.min(1,(m-lo+head+fade)/fade,(hi+head+fade-m)/fade))),0);
  const output=new Map(source.map(([m,h])=>[m,h]));
  for(const [a,b] of zones)for(let m=Math.floor(a-head-fade);m<=b+head+fade;m+=3)if(inZone(m)>0&&!output.has(m))output.set(m,original(m));
  return [...output].map(([m,h])=>{let t=inZone(m);if(!t)return [m,h];t=t*t*(3-2*t);let total=0,w=0;
    // Symmetric local 17 m sigma kernel: no lag/forward-only bias. Smoothly
    // hand back to the untouched road on both sides, before the next junction.
    for(let d=-51;d<=51;d+=3){const v=Math.exp(-.5*(d/17)**2);w+=v;total+=v*original(m+d);}
    return [m,h+t*(total/w-h)];
  }).sort((a,b)=>a[0]-b[0]);
}

const EPSILON = 1e-6;

function distance(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function extrapolate(point, next) {
  return [2 * point[0] - next[0], 2 * point[1] - next[1]];
}

function blend(a, b, ta, tb, t) {
  const span = Math.max(EPSILON, tb - ta);
  const left = (tb - t) / span, right = (t - ta) / span;
  return [a[0] * left + b[0] * right, a[1] * left + b[1] * right];
}

function centripetalSpan(p0, p1, p2, p3, ratio) {
  const t0 = 0;
  const t1 = t0 + Math.max(EPSILON, Math.sqrt(distance(p0, p1)));
  const t2 = t1 + Math.max(EPSILON, Math.sqrt(distance(p1, p2)));
  const t3 = t2 + Math.max(EPSILON, Math.sqrt(distance(p2, p3)));
  const t = t1 + (t2 - t1) * ratio;
  const a1 = blend(p0, p1, t0, t1, t);
  const a2 = blend(p1, p2, t1, t2, t);
  const a3 = blend(p2, p3, t2, t3, t);
  const b1 = blend(a1, a2, t0, t2, t);
  const b2 = blend(a2, a3, t1, t3, t);
  return blend(b1, b2, t1, t2, t);
}

/** Sample a centripetal Catmull-Rom road so tight or unevenly-spaced controls stay smooth. */
export function smoothRoutePolyline(points, { maxPointSpacingMeters = 5, closed = false } = {}) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('At least two route points are required');
  const source = points.map(point => [Number(point[0]), Number(point[1])]);
  if (source.some(point => !point.every(Number.isFinite))) throw new Error('Route points must be finite');
  const spacing = Math.max(0.5, Number(maxPointSpacingMeters) || 5);
  const isClosed = closed || (source.length > 2 && distance(source[0], source.at(-1)) <= EPSILON);
  const controls = isClosed ? source.slice(0, -1) : source;
  if (controls.length < 3) return source;

  const spanCount = isClosed ? controls.length : controls.length - 1;
  const sampled = [];
  for (let index = 0; index < spanCount; index++) {
    const p1 = controls[index], p2 = controls[(index + 1) % controls.length];
    const p0 = isClosed
      ? controls[(index - 1 + controls.length) % controls.length]
      : index > 0 ? controls[index - 1] : extrapolate(p1, p2);
    const p3 = isClosed
      ? controls[(index + 2) % controls.length]
      : index + 2 < controls.length ? controls[index + 2] : extrapolate(p2, p1);
    const subdivisions = Math.max(4, Math.ceil(distance(p1, p2) / spacing));
    for (let step = 0; step < subdivisions; step++) sampled.push(centripetalSpan(p0, p1, p2, p3, step / subdivisions));
  }
  sampled.push(isClosed ? sampled[0].slice() : controls.at(-1).slice());
  return sampled;
}

export function routePolylineLength(points) {
  return points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
}

function stretchRouteControls(points, factor) {
  const scale = Number(factor);
  if (!Number.isFinite(scale) || scale <= 1 || points.length < 3) return points;
  const cumulative = [0];
  for (let index = 1; index < points.length; index++) cumulative.push(cumulative.at(-1) + distance(points[index - 1], points[index]));
  const total = Math.max(EPSILON, cumulative.at(-1)), start = points[0], end = points.at(-1);
  return points.map((point, index) => {
    const ratio = cumulative[index] / total;
    const chord = [start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio];
    return [chord[0] + (point[0] - chord[0]) * scale, chord[1] + (point[1] - chord[1]) * scale];
  });
}

function simplifyRouteControls(points, toleranceMeters) {
  const tolerance = Number(toleranceMeters);
  if (!Number.isFinite(tolerance) || tolerance <= 0 || points.length < 3) return points;
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]], toleranceSquared = tolerance * tolerance;
  while (stack.length) {
    const [start, end] = stack.pop(), a = points[start], b = points[end];
    const dx = b[0] - a[0], dy = b[1] - a[1], spanSquared = dx * dx + dy * dy;
    let farthest = -1, maximum = toleranceSquared;
    for (let index = start + 1; index < end; index++) {
      const point = points[index];
      const ratio = spanSquared > EPSILON ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / spanSquared)) : 0;
      const ex = point[0] - (a[0] + dx * ratio), ey = point[1] - (a[1] + dy * ratio), distanceSquared = ex * ex + ey * ey;
      if (distanceSquared > maximum) { maximum = distanceSquared; farthest = index; }
    }
    if (farthest >= 0) { keep[farthest] = 1; stack.push([start, farthest], [farthest, end]); }
  }
  return points.filter((_, index) => keep[index]);
}

function alignRouteControlsToEndpoints(points, start, end) {
  if (points.length < 2) return points;
  const sourceStart = points[0], sourceEnd = points.at(-1);
  const sourceDx = sourceEnd[0] - sourceStart[0], sourceDy = sourceEnd[1] - sourceStart[1];
  const targetDx = end.x - start.x, targetDy = end.y - start.y;
  const sourceLength = Math.hypot(sourceDx, sourceDy), targetLength = Math.hypot(targetDx, targetDy);
  if (sourceLength < EPSILON || targetLength < EPSILON) return points;
  const scale = targetLength / sourceLength;
  const angle = Math.atan2(targetDy, targetDx) - Math.atan2(sourceDy, sourceDx);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return points.map(point => {
    const dx = (point[0] - sourceStart[0]) * scale, dy = (point[1] - sourceStart[1]) * scale;
    return [start.x + dx * cosine - dy * sine, start.y + dx * sine + dy * cosine];
  });
}

function cornerCutPolyline(points, iterations) {
  let result = points;
  const count = Math.max(0, Math.min(7, Math.round(Number(iterations) || 0)));
  for (let pass = 0; pass < count; pass++) {
    const cut = [result[0]];
    for (let index = 1; index < result.length; index++) {
      const a = result[index - 1], b = result[index];
      cut.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      cut.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    cut.push(result.at(-1));
    result = cut;
  }
  return result;
}

function resamplePolyline(points, spacing) {
  const step = Math.max(0.5, Number(spacing) || 5), total = routePolylineLength(points), result = [];
  let spanIndex = 1, spanStartDistance = 0;
  for (let target = 0; target < total; target += step) {
    while (spanIndex < points.length - 1) {
      const span = distance(points[spanIndex - 1], points[spanIndex]);
      if (spanStartDistance + span >= target - EPSILON) break;
      spanStartDistance += span; spanIndex++;
    }
    const a = points[spanIndex - 1], b = points[spanIndex], span = Math.max(EPSILON, distance(a, b));
    const ratio = Math.max(0, Math.min(1, (target - spanStartDistance) / span));
    result.push([a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio]);
  }
  if (!result.length || distance(result.at(-1), points.at(-1)) > EPSILON) result.push(points.at(-1).slice());
  else result[result.length - 1] = points.at(-1).slice();
  return result;
}

function pointAtDistance(points, targetDistance) {
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    const span = distance(points[index - 1], points[index]);
    if (travelled + span >= targetDistance || index === points.length - 1) {
      const ratio = span > EPSILON ? Math.max(0, Math.min(1, (targetDistance - travelled) / span)) : 0;
      return [
        points[index - 1][0] + (points[index][0] - points[index - 1][0]) * ratio,
        points[index - 1][1] + (points[index][1] - points[index - 1][1]) * ratio
      ];
    }
    travelled += span;
  }
  return points.at(-1).slice();
}

function slicePolyline(points, startDistance, endDistance) {
  const result = [pointAtDistance(points, startDistance)];
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    travelled += distance(points[index - 1], points[index]);
    if (travelled > startDistance + EPSILON && travelled < endDistance - EPSILON) result.push(points[index].slice());
  }
  const end = pointAtDistance(points, endDistance);
  if (distance(result.at(-1), end) > EPSILON) result.push(end);
  return result;
}

// Local fictional Bay–Pienza detour. The original source roads and both shared
// endpoints are not modified. Keep the existing connector's physical/logical
// conversion exactly: unchanged prefix stations and translated suffix stations
// retain their old geometry, rather than globally redistributing the distance.
export function designBayPienzaDetour(oldPoints,oldLength,{fromStation=10500,toStation=15100}={}){
 const physical=routePolylineLength(oldPoints),scale=physical/oldLength,from=fromStation*scale,to=toStation*scale;
 const start=pointAtDistance(oldPoints,from),end=pointAtDistance(oldPoints,to);
 const controls=[pointAtDistance(oldPoints,from-150),start,pointAtDistance(oldPoints,from+80),[7400,6575],[7575,6900],[7650,7440],[7900,7730],[8350,7880],[8800,7910],[9570,7780],[9650,7180],[9750,6500],[9880,6000],[10210,5665],pointAtDistance(oldPoints,to-80),end,pointAtDistance(oldPoints,to+150)];
 const spline=smoothRoutePolyline(controls,{maxPointSpacingMeters:3});
 const at=p=>spline.findIndex(q=>distance(p,q)<1e-8),i=at(start),j=at(end);
 if(i<0||j<=i)throw new Error('Bay–Pienza detour lost its original anchors');
 const local=spline.slice(i,j+1);local[0]=start;local[local.length-1]=end;
 const points=[...slicePolyline(oldPoints,0,from).slice(0,-1),...local,...slicePolyline(oldPoints,to,physical).slice(1)];
 const newPhysical=routePolylineLength(points),lengthMeters=newPhysical/scale;
 return {points,local,physical,newPhysical,lengthMeters,delta:lengthMeters-oldLength,fromStation,toStation,localPhysical:routePolylineLength(local),originalPhysical:to-from};
}

function endpointTangent(points, atStart) {
  const indices = atStart
    ? Array.from({ length: points.length - 1 }, (_, index) => index + 1)
    : Array.from({ length: points.length - 1 }, (_, index) => points.length - 1 - index);
  for (const index of indices) {
    const dx = points[index][0] - points[index - 1][0], dy = points[index][1] - points[index - 1][1];
    const length = Math.hypot(dx, dy);
    if (length > EPSILON) return [dx / length, dy / length];
  }
  return [0, 0];
}

function normalizeVector(vector) {
  const length = Math.hypot(vector[0], vector[1]);
  return length > EPSILON ? [vector[0] / length, vector[1] / length] : [0, 0];
}

function bezierPoint(p0, p1, p2, p3, t) {
  const inverse = 1 - t, a = inverse * inverse * inverse, b = 3 * inverse * inverse * t;
  const c = 3 * inverse * t * t, d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]
  ];
}

function mergeBranchOptions(existing = [], incoming = []) {
  return [...new Map([...existing, ...incoming].map(branch => [`${branch.edge}:${branch.side}`, branch])).values()];
}

function mergeJunctionRecords(junctions = []) {
  const records = new Map();
  for (const junction of junctions) {
    const previous = records.get(junction.id) || {};
    const record = { ...previous, ...junction };
    if (previous.branches || junction.branches) record.branches = mergeBranchOptions(previous.branches, junction.branches);
    if (previous.reverseBranches || junction.reverseBranches) record.reverseBranches = mergeBranchOptions(previous.reverseBranches, junction.reverseBranches);
    records.set(junction.id, record);
  }
  return records;
}

function junctionFlowDirections(graph, controlsById) {
  const segments = new Map(graph.segments.map(segment => [segment.id, segment]));
  const directions = new Map();
  for (const junction of mergeJunctionRecords(graph.junctions).values()) {
    if(junction.preserveOriginalGeometry) continue;
    const explicit = Array.isArray(junction.flowDirection)
      ? normalizeVector(junction.flowDirection.map(Number))
      : null;
    if (explicit?.some(Number.isFinite) && Math.hypot(...explicit) > EPSILON) {
      directions.set(junction.id, explicit);
      continue;
    }

    const branchOptions = [...(junction.branches || []), ...(junction.reverseBranches || [])]
      .filter(branch => {
        const edge = segments.get(branch.edge);
        return edge && edge.from !== edge.to;
      });
    const defaultBranch = branchOptions.find(branch => branch.default)
      || branchOptions.find(branch => branch.side === graph.junctionControl?.defaultSide)
      || branchOptions[0];
    const segment = segments.get(defaultBranch?.edge);
    const controls = controlsById.get(defaultBranch?.edge);
    let tangent = null;
    if (segment && controls) {
      tangent = segment.from === junction.id
        ? endpointTangent(controls, true)
        : segment.to === junction.id ? endpointTangent(controls, false) : null;
    }
    if (!tangent || Math.hypot(...tangent) <= EPSILON) {
      const fallback = graph.segments
        .filter(edge => edge.from === junction.id || edge.to === junction.id)
        .sort((a, b) => Number(b.lengthMeters) - Number(a.lengthMeters))[0];
      const points = controlsById.get(fallback?.id);
      if (fallback && points) tangent = endpointTangent(points, fallback.from === junction.id);
    }
    if (tangent && Math.hypot(...tangent) > EPSILON) directions.set(junction.id, normalizeVector(tangent));
  }
  return directions;
}

/** Bring each junction leg into a shared flow tangent over a broad, reversible arc. */
function easeJunctionEndpoint(points, flowDirection, atStart, { blendMeters, maxPointSpacingMeters }) {
  const totalLength = routePolylineLength(points);
  const blendLength = Math.min(blendMeters, totalLength * 0.2);
  if (blendLength < 6 || totalLength < 18) return points;
  const anchorDistance = atStart ? blendLength : totalLength - blendLength;
  const anchor = pointAtDistance(points, anchorDistance);
  const endpoint = atStart ? points[0] : points.at(-1);
  const chord = distance(endpoint, anchor);
  if (chord < 2) return points;

  const probe = Math.min(3, blendLength * 0.1);
  const before = pointAtDistance(points, Math.max(0, anchorDistance - probe));
  const after = pointAtDistance(points, Math.min(totalLength, anchorDistance + probe));
  const anchorTangent = normalizeVector([after[0] - before[0], after[1] - before[1]]);
  if (Math.hypot(...anchorTangent) <= EPSILON) return points;

  const handle = Math.min(blendLength * 0.58, chord * 0.86);
  const start = atStart ? endpoint : anchor;
  const end = atStart ? anchor : endpoint;
  const endpointDirection = endpointTangent(points, atStart);
  const flowSign = endpointDirection[0] * flowDirection[0] + endpointDirection[1] * flowDirection[1] < 0 ? -1 : 1;
  const endpointFlow = [flowDirection[0] * flowSign, flowDirection[1] * flowSign];
  const startTangent = atStart ? endpointFlow : anchorTangent;
  const endTangent = atStart ? anchorTangent : endpointFlow;
  const control1 = [start[0] + startTangent[0] * handle, start[1] + startTangent[1] * handle];
  const control2 = [end[0] - endTangent[0] * handle, end[1] - endTangent[1] * handle];
  const subdivisions = Math.max(8, Math.ceil((blendLength + handle) / Math.max(0.5, maxPointSpacingMeters)));
  const curve = Array.from({ length: subdivisions + 1 }, (_, index) =>
    bezierPoint(start, control1, control2, end, index / subdivisions));

  if (atStart) {
    const remainder = slicePolyline(points, blendLength, totalLength);
    const result = [...curve.slice(0, -1), ...remainder];
    result[0] = points[0].slice();
    result[result.length - 1] = points.at(-1).slice();
    return result;
  }
  const prefix = slicePolyline(points, 0, anchorDistance);
  const result = [...prefix.slice(0, -1), ...curve];
  result[0] = points[0].slice();
  result[result.length - 1] = points.at(-1).slice();
  return result;
}

function linearProfileHeight(profile, distanceMeters) {
  if (!Array.isArray(profile) || !profile.length) return 0;
  for (let index = 1; index < profile.length; index++) {
    const [nextDistance, nextHeight] = profile[index], [previousDistance, previousHeight] = profile[index - 1];
    if (distanceMeters <= nextDistance) {
      const span = nextDistance - previousDistance;
      const ratio = span > EPSILON ? Math.max(0, Math.min(1, (distanceMeters - previousDistance) / span)) : 0;
      return previousHeight + (nextHeight - previousHeight) * ratio;
    }
  }
  return profile.at(-1)[1];
}

/** Start on a clean piece of road: roll toward the junction when aligned, otherwise just past it. */
export function createWorldRouteStartApproach(graph, {
  startNodeId,
  direction = 'forward',
  distanceMeters = 80,
  sampleElevationAt = linearProfileHeight
} = {}) {
  if (direction !== 'forward' && direction !== 'reverse') throw new Error('direction must be "forward" or "reverse"');
  const node = graph?.nodes?.find(item => item.id === startNodeId);
  const junction = graph?.junctions?.find(item => item.id === startNodeId);
  if (!node || !junction) return null;

  const branches = direction === 'reverse' && junction.reverseBranches?.length
    ? junction.reverseBranches
    : (junction.branches || []);
  const preferredSide = graph.junctionControl?.defaultSide || 'left';
  const selectedBranch = branches.find(branch => branch.side === preferredSide)
    || branches.find(branch => branch.default)
    || branches[0];
  const directional = graph.segments.filter(segment => segment.from === segment.to
    || (direction === 'forward' ? segment.from === startNodeId : segment.to === startNodeId));
  const firstSegment = directional.find(segment => segment.id === selectedBranch?.edge) || directional[0];
  if (!firstSegment) return null;
  const firstPoints = direction === 'reverse'
    ? [...firstSegment.mapPoints].reverse()
    : firstSegment.mapPoints;
  const outgoingTangent = endpointTangent(firstPoints, true);

  const incoming = graph.segments
    .filter(segment => segment.startApproach !== false && segment.from !== segment.to && (direction === 'forward' ? segment.to === startNodeId : segment.from === startNodeId))
    .map(segment => {
      const points = direction === 'reverse' ? [...segment.mapPoints].reverse() : segment.mapPoints;
      const tangent = endpointTangent(points, false);
      return { segment, points, alignment: tangent[0] * outgoingTangent[0] + tangent[1] * outgoingTangent[1] };
    })
    .sort((a, b) => b.alignment - a.alignment)[0];
  // The track gate is a real outward selection junction. Keep its explicit
  // forward roll-in on the Alpine connector so all three choices still arrive
  // at the gate after rounding the approach away from the track's pavement.
  const trackGateRollIn = direction === 'forward' && startNodeId === 'track-gate' && incoming?.segment.id === 'alpine-fork-to-track';
  const hasAlignedIncoming = incoming && (incoming.alignment >= 0.65 || trackGateRollIn);
  const source = hasAlignedIncoming ? incoming.segment : firstSegment;
  const points = hasAlignedIncoming ? incoming.points : firstPoints;
  const totalLength = routePolylineLength(points);
  const requestedLength = Number(distanceMeters);
  const rollRouteLength = Math.min(Number.isFinite(requestedLength) && requestedLength > 0 ? requestedLength : 80, source.lengthMeters * 0.25);
  if (rollRouteLength < 4) return null;
  const rollDistance = rollRouteLength * totalLength / source.lengthMeters;
  const startDistance = hasAlignedIncoming ? totalLength - rollDistance : rollDistance;
  const endDistance = hasAlignedIncoming ? totalLength : totalLength;
  const mapPoints = slicePolyline(points, startDistance, endDistance);
  const visualSpan = endDistance - startDistance;
  const routeLength = source.lengthMeters * visualSpan / totalLength;
  const canonicalDistanceAt = travelled => {
    const orientedDistance = startDistance + visualSpan * Math.max(0, Math.min(1, travelled / routeLength));
    const ratio = Math.max(0, Math.min(1, orientedDistance / totalLength));
    return (direction === 'forward' ? ratio : 1 - ratio) * source.lengthMeters;
  };
  const elevationProfile = [];
  for (let travelled = 0; travelled < routeLength; travelled += 5) {
    elevationProfile.push([travelled, sampleElevationAt(source.elevationProfile, canonicalDistanceAt(travelled))]);
  }
  elevationProfile.push([routeLength, sampleElevationAt(source.elevationProfile, canonicalDistanceAt(routeLength))]);

  const approachNodeId = `world-start:${startNodeId}`;
  const startPoint = mapPoints[0];
  const endNodeId = hasAlignedIncoming ? startNodeId : (direction === 'forward' ? source.to : source.from);
  const approachNode = {
    id: approachNodeId,
    name: `${node.name || startNodeId} roll-in`,
    kind: 'start',
    x: startPoint[0],
    y: startPoint[1],
    elevationMeters: elevationProfile[0][1]
  };
  const approachSegment = {
    id: 'world-start-approach',
    name: source.name,
    kind: 'connector',
    from: approachNodeId, to: endNodeId,
    lengthMeters: routeLength,
    landscape: source.landscape,
    profileBaseMeters: elevationProfile[0][1],
    mapPoints,
    elevationProfile,
    logicalOnly: true,
    surfaceSource: { id: source.id, from: canonicalDistanceAt(0) / source.lengthMeters, to: canonicalDistanceAt(routeLength) / source.lengthMeters }
  };
  return { node: approachNode, segment: approachSegment, startNodeId: approachNodeId };
}

/** Transform the authored atlas into the shared 3D road coordinates used by riding and terrain. */
export function buildWorldRouteGeometry(graph, {
  mapScale = 13.2,
  mountainExpansion = 2.2,
  trackExpansion = 4,
  maxPointSpacingMeters = 3,
  junctionBlendMeters = 40,
  roundedAuthoredBends = true
} = {}) {
  const bayReview=graph.segments.find(segment=>segment.bayPienzaReview?.id===segment.id);
  if(bayReview){const r=bayReview.bayPienzaReview;const heights=[bayReview.elevationProfile[0][1],bayReview.elevationProfile.at(-1)[1]];
    graph={...graph,segments:graph.segments.map(segment=>segment!==bayReview?segment:{...segment,lengthMeters:r.baseLengthMeters,elevationProfile:[[0,heights[0]],[r.baseLengthMeters,heights[1]]],bayPienzaReview:undefined})};
  }
  const hillGate = graph.nodes.find(node => node.id === 'hill-gate');
  if (!hillGate) throw new Error('World route geometry needs a hill-gate node');
  const hillOrigin = [(hillGate.x - 500) * mapScale, (hillGate.y - 250) * mapScale];
  const trackOrigin = [(860 - 500) * mapScale, (170 - 250) * mapScale];
  const mapNode = node => {
    const point = Array.isArray(node.worldPosition)
      ? [Number(node.worldPosition[0]), Number(node.worldPosition[1])]
      : [(node.x - 500) * mapScale, (node.y - 250) * mapScale];
    if (node.id !== 'hill-summit') return { ...node, x: point[0], y: point[1] };
    return {
      ...node,
      x: hillOrigin[0] + (point[0] - hillOrigin[0]) * mountainExpansion,
      y: hillOrigin[1] + (point[1] - hillOrigin[1]) * mountainExpansion
    };
  };
  const nodes = graph.nodes.map(mapNode);
  for (const node of nodes) {
    if (!node.worldOffsetFrom || !Array.isArray(node.worldOffset)) continue;
    const origin = nodes.find(item => item.id === node.worldOffsetFrom);
    if (!origin) throw new Error(`Node "${node.id}" references an unknown worldOffsetFrom node`);
    node.x = origin.x + Number(node.worldOffset[0] || 0);
    node.y = origin.y + Number(node.worldOffset[1] || 0);
  }
  const controlsById = new Map(graph.segments.map(segment => {
    let controls;
    if (segment.id === 'track-loop') {
      controls = segment.mapPoints.map(([x, y]) => [
        trackOrigin[0] + (x - 860) * trackExpansion,
        trackOrigin[1] + (y - 170) * trackExpansion
      ]);
    } else if (Array.isArray(segment.geometryPoints)) {
      const origin = nodes.find(node => node.id === segment.from);
      controls = segment.geometryPoints.map(([x, y]) => [origin.x + Number(x), origin.y + Number(y)]);
    } else {
      const isMountain = segment.id === 'greenfell-climb' || segment.id === 'greenfell-descent';
      controls = segment.mapPoints.map(([x, y]) => {
        const point = [(x - 500) * mapScale, (y - 250) * mapScale];
        return isMountain ? [
          hillOrigin[0] + (point[0] - hillOrigin[0]) * mountainExpansion,
          hillOrigin[1] + (point[1] - hillOrigin[1]) * mountainExpansion
        ] : point;
      });
    }
    const from = nodes.find(node => node.id === segment.from), to = nodes.find(node => node.id === segment.to);
    if (segment.alignMapToWorldEndpoints) controls = alignRouteControlsToEndpoints(controls, from, to);
    controls[0] = [from.x, from.y]; controls[controls.length - 1] = [to.x, to.y];
    controls = simplifyRouteControls(controls, segment.geometrySimplifyMeters);
    controls[0] = [from.x, from.y]; controls[controls.length - 1] = [to.x, to.y];
    controls = stretchRouteControls(controls, segment.geometryStretch);
    return [segment.id, controls];
  }));
  const junctionFlows = junctionFlowDirections(graph, controlsById);
  const segments = graph.segments.map(segment => {
    let controls = controlsById.get(segment.id);
    if(segment.geometryNativeExact)return {...segment,mapPoints:controls};
    if (segment.from !== segment.to) {
      const startFlow = junctionFlows.get(segment.from), endFlow = junctionFlows.get(segment.to);
      const startFan=fanTangent(segment.from,segment.id,true),endFan=fanTangent(segment.to,segment.id,false);
      if ((startFan||startFlow) && segment.junctionFlowStart !== false) controls = easeJunctionEndpoint(controls, startFan??startFlow, true, { blendMeters: startFan?84:junctionBlendMeters, maxPointSpacingMeters });
      if ((endFan||endFlow) && segment.junctionFlowEnd !== false) controls = easeJunctionEndpoint(controls, endFan??endFlow, false, { blendMeters: endFan?84:junctionBlendMeters, maxPointSpacingMeters });
    }
    if (segment.id === 'stelvio-ridge-continuation') {
      const climb = controlsById.get('stelvio-ai-climb');
      if (climb) controls = easeJunctionEndpoint(controls, endpointTangent(climb, false), true, { blendMeters: 60, maxPointSpacingMeters });
    }
    const maxSegmentSpacing = Math.min(maxPointSpacingMeters, Number(segment.geometryPointSpacingMeters) || maxPointSpacingMeters);
    const mapPoints = segment.geometryCurveMode === 'corner-cut'
      ? resamplePolyline(cornerCutPolyline(controls, segment.geometryCornerCutIterations), maxSegmentSpacing)
      : smoothRoutePolyline(controls, { maxPointSpacingMeters: maxSegmentSpacing, closed: segment.from === segment.to });
    const elevationProfile=rideHeightProfile(segment);
    // Profile statistics stay tied to the unchanged imported recording, as do
    // personal-course planning goals. Motion and road geometry use the virtual curve.
    return {...segment,mapPoints,elevationProfile,
      ...(elevationProfile!==segment.elevationProfile?{sourceElevationProfile:segment.elevationProfile}:{})};
  });
  // The synthetic closure originally doubled back beside an elevated earlier
  // pass of Pienza, putting its asphalt directly over the player's camera.
  // Continue the recorded heading first, curve around that pass, then join
  // the existing link. Keep both anchors and the GPX/virtual ride distance.
  const pienzaClose=segments.find(segment=>segment.id==='pienza-close');
  if(pienzaClose && pienzaClose.from==='pienza-finish' && !pienzaClose.pienzaAuthoredLoop && routePolylineLength(pienzaClose.mapPoints)>600){
    const old=pienzaClose.mapPoints,total=routePolylineLength(old),origin=old[0];
    const routeOut=[[-.35,15],[7,32],[29,40],[52,28],[64,6],[66,-34],[57,-85],[45,-130]];
    const controls=[origin,...routeOut.map(([x,z])=>[origin[0]+x,origin[1]+z]),pointAtDistance(old,180),pointAtDistance(old,200)];
    pienzaClose.mapPoints=[...smoothRoutePolyline(controls,{maxPointSpacingMeters}).slice(0,-1),...slicePolyline(old,200,total)];
  }
  const shaped=shapeWorldConnectorCurves({
    ...graph,
    nodes,
    segments,
    junctions: [...mergeJunctionRecords(graph.junctions).values()].map(junction => ({
      ...junction,
      ...(junctionFlows.has(junction.id) ? { flowDirection: junctionFlows.get(junction.id) } : {})
    }))
  },{measure:false}).graph;
  if(!bayReview)return shapeSnowridgeEastCrown(shapeCrownBridge(shapeAzureBridge(applyLeckSnowridgeGeometry(roundedAuthoredBends?roundAuthoredWorldBends(shaped).graph:shaped))));
  const original=shaped.segments.find(segment=>segment.id===bayReview.id),r=bayReview.bayPienzaReview;
  const detour=designBayPienzaDetour(original.mapPoints,r.baseLengthMeters,r);
  if(Math.abs(detour.physical-r.baseMapLengthMeters)>1e-6||Math.abs(detour.lengthMeters-r.lengthMeters)>1e-6)throw new Error('Review Bay–Pienza original geometry changed; regenerate measured connector before release');
  const final={...shaped,segments:shaped.segments.map(segment=>segment!==original?segment:{...segment,mapPoints:detour.points,lengthMeters:r.lengthMeters,elevationProfile:bayReview.elevationProfile,bayPienzaReview:r,mapLabel:bayReview.mapLabel})};
  return shapeSnowridgeEastCrown(shapeCrownBridge(shapeAzureBridge(applyLeckSnowridgeGeometry(roundedAuthoredBends?roundAuthoredWorldBends(final).graph:final))));
}

