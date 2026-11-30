import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createElevationProfileSampler } from '../assets/world-route-runtime.js';

const sourceRoot = process.argv[2] || `${process.env.USERPROFILE}\\Downloads`;
const outputPath = resolve('assets/world-gpx-route-data.js');
const earthRadiusMeters = 6371008.8;
const radians = value => value * Math.PI / 180;
const atlasScaleUnitsPerMeter = 0.05;
const sources = [
  { id: 'leuvenCity', source: 'RGT_Cycling_Leuven_City_Flanders.gpx', title: 'Leuven · Bochtenwerk & Korte Klimmen', mapAnchor: [985, 310], mapRotationDegrees: 0, mapRegionLabelPosition: [940, 112] },
  { id: 'tuesdayBorder', source: 'RGT_Cycling_Tuesday_Group_Ride (2).gpx', title: 'Borderlands · Epische Grensrit', mapAnchor: [1270, 360], mapRotationDegrees: 0, mapRegionLabelPosition: [1270, 215] },
  { id: 'tuesdayFlanders', source: 'RGT_Cycling_Tuesday_Group_Ride (1).gpx', title: 'Vlaanderens Mooiste', mapAnchor: [1100, 490], mapRotationDegrees: 0, mapRegionLabelPosition: [1085, 610] },
  { id: 'pienza', source: 'RGT_Cycling_Pienza.gpx', title: 'Pienza · Toscaanse Heuvels', mapAnchor: [1190, 150], mapRotationDegrees: 0, mapRegionLabelPosition: [1190, 80] }
];

function distance(a, b) {
  const dLat = radians(b.lat - a.lat), dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}
function atDistance(points, cumulative, meters) {
  let low = 1, high = cumulative.length - 1;
  while (low < high) { const mid = (low + high) >> 1; if (cumulative[mid] < meters) low = mid + 1; else high = mid; }
  const span = Math.max(1e-9, cumulative[low] - cumulative[low - 1]);
  const t = Math.max(0, Math.min(1, (meters - cumulative[low - 1]) / span));
  const a = points[low - 1], b = points[low];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ele: a.ele + (b.ele - a.ele) * t };
}
function polylineLength(points) { return points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0); }
function segmentHit(a, b, c, d) {
  const cross = (u, v) => u[0] * v[1] - u[1] * v[0], r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = cross(r, s);
  if (Math.abs(den) < 1e-8) return null;
  const offset = [c[0] - a[0], c[1] - a[1]], t = cross(offset, s) / den, u = cross(offset, r) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}
const generated = [];
for (const route of sources) {
  const xml = await readFile(resolve(sourceRoot, route.source), 'utf8');
  const points = [...xml.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)].map(match => ({
    lat: Number(match[1].match(/\blat="([^"]+)"/)?.[1]), lon: Number(match[1].match(/\blon="([^"]+)"/)?.[1]),
    ele: Number(match[2].match(/<ele>([^<]+)<\/ele>/)?.[1])
  }));
  if (points.length < 2 || points.some(point => ![point.lat, point.lon, point.ele].every(Number.isFinite))) throw new Error(`Invalid GPX track: ${route.source}`);
  const origin = points[0], cosLat = Math.cos(radians(origin.lat));
  for (const point of points) {
    point.x = earthRadiusMeters * radians(point.lon - origin.lon) * cosLat;
    point.y = -earthRadiusMeters * radians(point.lat - origin.lat);
  }
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative.at(-1) + distance(points[i - 1], points[i]));
  const lengthMeters = cumulative.at(-1), closing = Math.hypot(points.at(-1).x, points.at(-1).y);
  // Keep the recorded route shape while filtering GPS jitter at a scale that
  // would otherwise create abrupt, unreadable bends on the world atlas.
  // Smooth from an immutable copy: updating points in-place biases the curve
  // toward the start and can introduce bends and crossings in the overview.
  const smoothRadius = 100;
  const originalXY = points.map(point => [point.x, point.y]);
  const smoothedXY = originalXY.map(([x, y]) => [x, y]);
  for (let i = 1; i < points.length - 1; i++) {
    let x = 0, y = 0, weightTotal = 0;
    for (let j = i; j >= 0 && cumulative[i] - cumulative[j] <= smoothRadius; j--) {
      const w = Math.max(0.05, 1 - (cumulative[i] - cumulative[j]) / (smoothRadius + 1)); x += originalXY[j][0] * w; y += originalXY[j][1] * w; weightTotal += w;
    }
    for (let j = i + 1; j < points.length && cumulative[j] - cumulative[i] <= smoothRadius; j++) {
      const w = Math.max(0.05, 1 - (cumulative[j] - cumulative[i]) / (smoothRadius + 1)); x += originalXY[j][0] * w; y += originalXY[j][1] * w; weightTotal += w;
    }
    smoothedXY[i] = [x / weightTotal, y / weightTotal];
  }
  for (let i = 0; i < points.length; i++) [points[i].x, points[i].y] = smoothedXY[i];
  const geometryPoints = [];
  for (let d = 0; d < lengthMeters; d += 20) { const p = atDistance(points, cumulative, d); geometryPoints.push([+p.x.toFixed(2), +p.y.toFixed(2)]); }
  const last = points.at(-1); geometryPoints.push([+last.x.toFixed(2), +last.y.toFixed(2)]);
  const bounds = {
    minX: Math.min(...points.map(point => point.x)), maxX: Math.max(...points.map(point => point.x)),
    minY: Math.min(...points.map(point => point.y)), maxY: Math.max(...points.map(point => point.y))
  };
  const [sx, sy] = [0, 0], endXY = [last.x, last.y], margin = 350;
  const closureCandidates = [[endXY, [sx, sy]]];
  const chordLength = Math.hypot(endXY[0] - sx, endXY[1] - sy) || 1;
  const normal = [-(endXY[1] - sy) / chordLength, (endXY[0] - sx) / chordLength];
  for (let offset = 10; offset <= margin; offset += 10) {
    for (const side of [-1, 1]) closureCandidates.push([endXY,
      [(endXY[0] + sx) / 2 + normal[0] * offset * side, (endXY[1] + sy) / 2 + normal[1] * offset * side], [sx, sy]]);
  }
  for (let offset = 25; offset <= margin; offset += 25) closureCandidates.push(
    [endXY, [bounds.maxX + offset, last.y], [bounds.maxX + offset, 0], [sx, sy]],
    [endXY, [bounds.minX - offset, last.y], [bounds.minX - offset, 0], [sx, sy]],
    [endXY, [last.x, bounds.minY - offset], [0, bounds.minY - offset], [sx, sy]],
    [endXY, [last.x, bounds.maxY + offset], [0, bounds.maxY + offset], [sx, sy]]
  );
  const closureCrosses = candidate => candidate.slice(1).some((b, ci) => points.slice(1).some((point, pi) => {
    const previous = points[pi];
    const hit = segmentHit(candidate[ci], b, [previous.x, previous.y], [point.x, point.y]);
    return hit && Math.hypot(hit[0] - endXY[0], hit[1] - endXY[1]) > 35 && Math.hypot(hit[0], hit[1]) > 35;
  }));
  const clearClosures = closureCandidates.filter(candidate => !closureCrosses(candidate));
  const closeGeometryPointsInRouteFrame = (clearClosures.length ? clearClosures : closureCandidates)
    .reduce((shortest, candidate) => polylineLength(candidate) < polylineLength(shortest) ? candidate : shortest);
  const closeGeometryPoints = closeGeometryPointsInRouteFrame.map(([x, y]) => [
    +(x - endXY[0]).toFixed(2), +(y - endXY[1]).toFixed(2)
  ]);
  const closingLengthMeters = Math.round(polylineLength(closeGeometryPoints));
  const elevationProfile = points.map((point, index) => [Math.round(cumulative[index]), +point.ele.toFixed(1)]);
  elevationProfile[0][0] = 0;
  elevationProfile[elevationProfile.length - 1][0] = Math.round(lengthMeters);
  // The in-ride elevation follows the runtime's smooth profile sampler and
  // 25 m ascent sampling. Keep raw GPX ascent separately for provenance.
  const sampleElevation = createElevationProfileSampler(elevationProfile);
  let sampledAscentMeters = 0, previousSample = sampleElevation(0);
  for (let d = 25; d < lengthMeters; d += 25) {
    const height = sampleElevation(d);
    sampledAscentMeters += Math.max(0, height - previousSample);
    previousSample = height;
  }
  const finalSample = sampleElevation(lengthMeters);
  sampledAscentMeters += Math.max(0, finalSample - previousSample);
  const [anchorX, anchorY] = route.mapAnchor;
  const rotation = radians(route.mapRotationDegrees || 0), cosRotation = Math.cos(rotation), sinRotation = Math.sin(rotation);
  const projectMapPoint = ([x, y]) => [
    +(anchorX + atlasScaleUnitsPerMeter * (x * cosRotation - y * sinRotation)).toFixed(1),
    +(anchorY + atlasScaleUnitsPerMeter * (x * sinRotation + y * cosRotation)).toFixed(1)
  ];
  const mapPoints = [];
  // Every GPX loop uses the same map scale and its own placed start anchor.
  // This keeps the real track shapes together on the shared landscape instead
  // of stretching each route to fill a separate rectangular map viewport.
  for (let d = 0; d < lengthMeters; d += Math.max(100, lengthMeters / 60)) {
    const p = atDistance(points, cumulative, d); mapPoints.push(projectMapPoint([p.x, p.y]));
  }
  mapPoints.push(projectMapPoint([last.x, last.y]));
  const mapStart = [...route.mapAnchor];
  const startElevationMeters = +points[0].ele.toFixed(1), endElevationMeters = +last.ele.toFixed(1);
  const mapClosurePoints = closeGeometryPointsInRouteFrame.map(projectMapPoint);
  const rawAscentMeters = +points.slice(1).reduce((sum, point, index) => sum + Math.max(0, point.ele - points[index].ele), 0).toFixed(1);
  generated.push({ ...route, lengthMeters: Math.round(lengthMeters), closingLengthMeters, startElevationMeters, endElevationMeters,
    geometryPoints, closeGeometryPoints, elevationProfile, mapPoints, mapStart, mapEnd: mapPoints.at(-1), mapClosurePoints, closeElevationProfile: [[0, endElevationMeters], [closingLengthMeters, startElevationMeters]],
    ascentMeters: rawAscentMeters, rawAscentMeters, sampledAscentMeters: +sampledAscentMeters.toFixed(1) });
}
await writeFile(outputPath, `// Generated from the four source GPX files; run tools/build-world-gpx-route-data.mjs to refresh.\nexport const WORLD_GPX_ROUTES = ${JSON.stringify(generated)};\n`);
console.log(`Wrote ${outputPath}: ${generated.map(route => `${route.id} ${route.lengthMeters} m + ${route.closingLengthMeters} m connector`).join(', ')}`);
