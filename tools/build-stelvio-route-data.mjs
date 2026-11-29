import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const inputPath = process.argv[2];
if (!inputPath) throw new Error('Usage: node tools/build-stelvio-route-data.mjs <source.gpx>');

const rawXml = await readFile(resolve(inputPath), 'utf8');
const rawPoints = [...rawXml.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)].map(match => {
  const latitude = Number(match[1].match(/\blat="([^"]+)"/)?.[1]);
  const longitude = Number(match[1].match(/\blon="([^"]+)"/)?.[1]);
  const elevation = Number(match[2].match(/<ele>([^<]+)<\/ele>/)?.[1]);
  const time = Date.parse(match[2].match(/<time>([^<]+)<\/time>/)?.[1] || '');
  if (![latitude, longitude, elevation].every(Number.isFinite)) throw new Error('GPX has a trackpoint without coordinates or elevation');
  return { latitude, longitude, elevation, time };
});
if (rawPoints.length < 2) throw new Error('GPX has fewer than two trackpoints');

const earthRadiusMeters = 6371008.8;
const radians = value => value * Math.PI / 180;
const distanceBetween = (a, b) => {
  const dLat = radians(b.latitude - a.latitude), dLon = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
};

let rawDistanceMeters = 0;
for (let index = 1; index < rawPoints.length; index++) rawDistanceMeters += distanceBetween(rawPoints[index - 1], rawPoints[index]);

// A one-second, kilometre-scale hop out and back is a recording glitch, not a road.
const sourcePoints = [rawPoints[0]], discardedHops = [];
for (let index = 1; index < rawPoints.length; index++) {
  const previous = sourcePoints.at(-1), point = rawPoints[index];
  const hopMeters = distanceBetween(previous, point);
  const elapsedSeconds = (point.time - previous.time) / 1000;
  if (hopMeters > 100 && elapsedSeconds >= 0 && elapsedSeconds <= 5) {
    discardedHops.push({ sourcePointIndex: index, distanceMeters: Math.round(hopMeters), elapsedSeconds });
    continue;
  }
  sourcePoints.push(point);
}

const cumulative = [0];
for (let index = 1; index < sourcePoints.length; index++) cumulative.push(cumulative.at(-1) + distanceBetween(sourcePoints[index - 1], sourcePoints[index]));
const totalLengthMeters = cumulative.at(-1);
const smoothingWindowMeters = 220;
const smoothingRadiusMeters = smoothingWindowMeters / 2;
const geometrySmoothingWindowMeters = 0;
const geometrySmoothingRadiusMeters = geometrySmoothingWindowMeters / 2;
const rideGeometrySpacingMeters = 10;
const headingSmoothingWindowMeters = 120;

function firstIndexAtDistance(distanceMeters) {
  let low = 0, high = cumulative.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (cumulative[middle] < distanceMeters) low = middle + 1;
    else high = middle;
  }
  return low;
}

function sampleRawElevation(distanceMeters) {
  const leftDistance = Math.max(0, distanceMeters - smoothingRadiusMeters);
  const rightDistance = Math.min(totalLengthMeters, distanceMeters + smoothingRadiusMeters);
  let index = Math.max(0, firstIndexAtDistance(leftDistance) - 1), weighted = 0, weights = 0;
  for (; index < sourcePoints.length && cumulative[index] <= rightDistance; index++) {
    const relative = Math.abs(cumulative[index] - distanceMeters) / smoothingRadiusMeters;
    const weight = Math.max(0, 0.5 + 0.5 * Math.cos(Math.PI * relative));
    weighted += sourcePoints[index].elevation * weight;
    weights += weight;
  }
  return weights ? weighted / weights : sourcePoints[Math.min(sourcePoints.length - 1, firstIndexAtDistance(distanceMeters))].elevation;
}

let passDistanceMeters = 0, smoothedPassElevationMeters = -Infinity;
for (let distanceMeters = 0; distanceMeters <= totalLengthMeters; distanceMeters += 10) {
  const elevation = sampleRawElevation(distanceMeters);
  if (elevation > smoothedPassElevationMeters) {
    smoothedPassElevationMeters = elevation;
    passDistanceMeters = distanceMeters;
  }
}
passDistanceMeters = Math.min(totalLengthMeters, Math.round(passDistanceMeters));
smoothedPassElevationMeters = sampleRawElevation(passDistanceMeters);
const sourceStartElevationMeters = sampleRawElevation(0);
const sourceEndElevationMeters = sampleRawElevation(totalLengthMeters);
const climbLengthMeters = Math.round(passDistanceMeters);
const ridgeLengthMeters = Math.round(totalLengthMeters - passDistanceMeters);
const virtualStartElevationMeters = 100;
const virtualPassElevationMeters = virtualStartElevationMeters + smoothedPassElevationMeters - sourceStartElevationMeters;
const virtualEndElevationMeters = virtualPassElevationMeters + sourceEndElevationMeters - smoothedPassElevationMeters;

const latitudeOrigin = radians(sourcePoints[0].latitude);
const projected = sourcePoints.map(point => [
  earthRadiusMeters * radians(point.longitude - sourcePoints[0].longitude) * Math.cos(latitudeOrigin),
  -earthRadiusMeters * radians(point.latitude - sourcePoints[0].latitude)
]);

const smoothedCoordinates = geometrySmoothingRadiusMeters === 0 ? projected.map(point => point.slice()) : projected.map((_, pointIndex) => {
  const centerDistance = cumulative[pointIndex];
  const first = Math.max(0, firstIndexAtDistance(centerDistance - geometrySmoothingRadiusMeters) - 1);
  const last = Math.min(sourcePoints.length - 1, firstIndexAtDistance(centerDistance + geometrySmoothingRadiusMeters));
  let x = 0, y = 0, totalWeight = 0;
  for (let index = first; index <= last; index++) {
    const relative = Math.abs(cumulative[index] - centerDistance) / geometrySmoothingRadiusMeters;
    const weight = Math.max(0, 0.5 + 0.5 * Math.cos(Math.PI * relative));
    x += projected[index][0] * weight;
    y += projected[index][1] * weight;
    totalWeight += weight;
  }
  return [x / totalWeight, y / totalWeight];
});
smoothedCoordinates[0] = projected[0];
smoothedCoordinates[smoothedCoordinates.length - 1] = projected.at(-1);

function coordinateAtDistance(distanceMeters) {
  const index = Math.max(1, Math.min(sourcePoints.length - 1, firstIndexAtDistance(distanceMeters)));
  const startDistance = cumulative[index - 1], span = Math.max(1e-9, cumulative[index] - startDistance);
  const ratio = Math.max(0, Math.min(1, (distanceMeters - startDistance) / span));
  return [
    smoothedCoordinates[index - 1][0] + (smoothedCoordinates[index][0] - smoothedCoordinates[index - 1][0]) * ratio,
    smoothedCoordinates[index - 1][1] + (smoothedCoordinates[index][1] - smoothedCoordinates[index - 1][1]) * ratio
  ];
}

const rawStart = coordinateAtDistance(0), headingPoint = coordinateAtDistance(Math.min(150, totalLengthMeters));
const heading = Math.atan2(headingPoint[1] - rawStart[1], headingPoint[0] - rawStart[0]);
const rotation = -Math.PI / 2 - heading;
const cosine = Math.cos(rotation), sine = Math.sin(rotation);
function rotatedCoordinate(distanceMeters) {
  const [x, y] = coordinateAtDistance(distanceMeters), dx = x - rawStart[0], dy = y - rawStart[1];
  return [dx * cosine - dy * sine, dx * sine + dy * cosine];
}

function buildSmoothedRidePoints() {
  const source = [];
  for (let distanceMeters = 0; distanceMeters < totalLengthMeters; distanceMeters += rideGeometrySpacingMeters) source.push(rotatedCoordinate(distanceMeters));
  source.push(rotatedCoordinate(totalLengthMeters));
  const sourceOrigin = source[0];
  const points = source.map(point => [point[0] - sourceOrigin[0], point[1] - sourceOrigin[1]]);
  const lengths = [0], headings = [0];
  for (let index = 1; index < points.length; index++) {
    const dx = points[index][0] - points[index - 1][0], dy = points[index][1] - points[index - 1][1];
    lengths.push(Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    let unwrapped = angle;
    while (unwrapped - headings[index - 1] > Math.PI) unwrapped -= Math.PI * 2;
    while (unwrapped - headings[index - 1] < -Math.PI) unwrapped += Math.PI * 2;
    headings.push(unwrapped);
  }
  const along = [0];
  for (let index = 1; index < lengths.length; index++) along.push(along.at(-1) + lengths[index]);
  const radius = headingSmoothingWindowMeters / 2;
  const smoothedHeadings = headings.map((_, index) => {
    let weighted = 0, weights = 0;
    for (let neighbor = index; neighbor >= 0 && along[index] - along[neighbor] <= radius; neighbor--) {
      const weight = Math.max(0, 0.5 + 0.5 * Math.cos(Math.PI * (along[index] - along[neighbor]) / radius));
      weighted += headings[neighbor] * weight; weights += weight;
    }
    for (let neighbor = index + 1; neighbor < headings.length && along[neighbor] - along[index] <= radius; neighbor++) {
      const weight = Math.max(0, 0.5 + 0.5 * Math.cos(Math.PI * (along[neighbor] - along[index]) / radius));
      weighted += headings[neighbor] * weight; weights += weight;
    }
    return weights ? weighted / weights : headings[index];
  });
  const smoothed = [points[0].slice()];
  for (let index = 1; index < points.length; index++) {
    const angle = smoothedHeadings[index - 1];
    smoothed.push([smoothed.at(-1)[0] + Math.cos(angle) * lengths[index], smoothed.at(-1)[1] + Math.sin(angle) * lengths[index]]);
  }
  const residualX = points.at(-1)[0] - smoothed.at(-1)[0], residualY = points.at(-1)[1] - smoothed.at(-1)[1];
  const pathLength = along.at(-1);
  for (let index = 1; index < smoothed.length; index++) {
    const ratio = along[index] / Math.max(1e-9, pathLength), ease = ratio * ratio * (3 - 2 * ratio);
    smoothed[index][0] += residualX * ease;
    smoothed[index][1] += residualY * ease;
  }
  smoothed[0] = points[0].slice();
  smoothed[smoothed.length - 1] = points.at(-1).slice();
  return smoothed;
}

const fullRidePoints = buildSmoothedRidePoints();
const projectedDistanceMeters = Number(fullRidePoints.slice(1).reduce((sum, point, index) => {
  const previous = fullRidePoints[index];
  return sum + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
}, 0).toFixed(1));
const passIndex = Math.min(fullRidePoints.length - 1, Math.round(passDistanceMeters / rideGeometrySpacingMeters));
const climbOrigin = fullRidePoints[0], passPoint = fullRidePoints[passIndex];
const climbRidePoints = fullRidePoints.slice(0, passIndex + 1).map(point => [Number((point[0] - climbOrigin[0]).toFixed(3)), Number((point[1] - climbOrigin[1]).toFixed(3))]);
const ridgeRidePoints = fullRidePoints.slice(passIndex).map(point => [Number((point[0] - passPoint[0]).toFixed(3)), Number((point[1] - passPoint[1]).toFixed(3))]);
const atlasStart = [712, 178], atlasScale = 0.014;
function atlasPoints(points, atlasOrigin, routeLengthMeters) {
  const result = [];
  for (let distanceMeters = 0; distanceMeters < routeLengthMeters; distanceMeters += 250) {
    const index = Math.min(points.length - 1, Math.floor(distanceMeters / rideGeometrySpacingMeters));
    const ratio = (distanceMeters / rideGeometrySpacingMeters) - index;
    const a = points[index], b = points[Math.min(points.length - 1, index + 1)];
    const x = a[0] + (b[0] - a[0]) * ratio, y = a[1] + (b[1] - a[1]) * ratio;
    result.push([Number((atlasOrigin[0] + x * atlasScale).toFixed(1)), Number((atlasOrigin[1] + y * atlasScale).toFixed(1))]);
  }
  const last = points.at(-1);
  result.push([Number((atlasOrigin[0] + last[0] * atlasScale).toFixed(1)), Number((atlasOrigin[1] + last[1] * atlasScale).toFixed(1))]);
  return result;
}
const climbMapPoints = atlasPoints(climbRidePoints, atlasStart, climbLengthMeters);
const ridgeMapPoints = atlasPoints(ridgeRidePoints, climbMapPoints.at(-1), ridgeLengthMeters);

function elevationProfile(startMeters, endMeters, baseElevationMeters, routeStartDistanceMeters) {
  const referenceElevationMeters = sampleRawElevation(routeStartDistanceMeters);
  const profile = [];
  for (let distanceMeters = 0; distanceMeters < endMeters - startMeters; distanceMeters += 250) {
    const sourceElevation = sampleRawElevation(routeStartDistanceMeters + distanceMeters);
    profile.push([Math.round(distanceMeters), Number((baseElevationMeters + sourceElevation - referenceElevationMeters).toFixed(1))]);
  }
  const finalDistance = Math.round(endMeters - startMeters);
  const finalSourceElevation = sampleRawElevation(endMeters);
  profile.push([finalDistance, Number((baseElevationMeters + finalSourceElevation - referenceElevationMeters).toFixed(1))]);
  return profile;
}
const climbElevationProfile = elevationProfile(0, passDistanceMeters, virtualStartElevationMeters, 0);
const ridgeElevationProfile = elevationProfile(passDistanceMeters, totalLengthMeters, virtualPassElevationMeters, passDistanceMeters);

let rawAscentMeters = 0, rawDescentMeters = 0;
for (let index = 1; index < sourcePoints.length; index++) {
  const change = sourcePoints[index].elevation - sourcePoints[index - 1].elevation;
  if (change > 0) rawAscentMeters += change;
  else rawDescentMeters -= change;
}

const data = {
  source: 'RGT Cycling - Passo Dello Stelvio',
  sourcePointCount: rawPoints.length,
  cleanedSourcePointCount: sourcePoints.length,
  sourceDistanceMeters: Math.round(rawDistanceMeters),
  cleanedSourceDistanceMeters: Math.round(totalLengthMeters),
  discardedTeleportHops: discardedHops,
  sourceStartElevationMeters: Number(sourceStartElevationMeters.toFixed(1)),
  sourcePassElevationMeters: Number(smoothedPassElevationMeters.toFixed(1)),
  sourcePassDistanceMeters: climbLengthMeters,
  sourceEndElevationMeters: Number(sourceEndElevationMeters.toFixed(1)),
  sourceRawAscentMeters: Math.round(rawAscentMeters),
  sourceRawDescentMeters: Math.round(rawDescentMeters),
  virtualStartElevationMeters,
  virtualPassElevationMeters: Number(virtualPassElevationMeters.toFixed(1)),
  virtualEndElevationMeters: Number(virtualEndElevationMeters.toFixed(1)),
  climbLengthMeters,
  ridgeLengthMeters,
  totalLengthMeters: climbLengthMeters + ridgeLengthMeters,
  climbMapPoints,
  ridgeMapPoints,
  climbElevationProfile,
  ridgeElevationProfile,
  rideGeometry: {
    spacingMeters: rideGeometrySpacingMeters,
    smoothingWindowMeters,
    geometrySmoothingWindowMeters,
    headingSmoothingWindowMeters,
    sourceDistanceMeters: Math.round(totalLengthMeters),
    projectedDistanceMeters,
    approachHeadingDegrees: -90,
    climbRidePoints,
    ridgeRidePoints
  }
};

const outputPath = resolve(fileURLToPath(new URL('../assets/stelvio-route-data.js', import.meta.url)));
await writeFile(outputPath, `// Static elevation and ride geometry from the GPX supplied by the user.\nexport const STELVIO_ROUTE_DATA = ${JSON.stringify(data)};\n`, 'utf8');
console.log(JSON.stringify({ outputPath, sourcePoints: rawPoints.length, cleanedPoints: sourcePoints.length, discardedHops, rawDistanceMeters: Math.round(rawDistanceMeters), cleanedDistanceMeters: Math.round(totalLengthMeters), climbLengthMeters, ridgeLengthMeters, virtualStartElevationMeters, virtualPassElevationMeters: Number(virtualPassElevationMeters.toFixed(1)), virtualEndElevationMeters: Number(virtualEndElevationMeters.toFixed(1)) }, null, 2));
