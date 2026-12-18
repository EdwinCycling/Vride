// Horizontal racing line and virtual braking; no commands go to the trainer.
function signedCurvature(a, b, c) {
  if (!a || !b || !c) return 0;
  const ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z;
  const left = Math.hypot(ax, az), right = Math.hypot(bx, bz);
  if (left < 1 || right < 1) return 0;
  return Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / ((left + right) / 2);
}

export function previewRideCorner(sample, station, speed) {
  const grip = 3.2, planningBrake = 1.65, stride = 6;
  let limit = Infinity, hereSum = 0, hereCount = 0, ahead = 0;
  const look = Math.max(30, Math.min(115, Math.max(0, speed) * 4.7));
  let a = sample(station - stride), b = sample(station);
  for (let distance = 0; distance <= look; distance += stride) {
    const c = sample(station + distance + stride);
    const curve = signedCurvature(a, b, c);
    a = b; b = c;
    if (distance <= stride) { hereSum += curve; hereCount++; }
    else if (distance <= 30 && Math.abs(curve) > Math.abs(ahead)) ahead = curve;
    // Ignore gentle bends; project a comfortable later speed back along the entry.
    if (Math.abs(curve) < .008) continue;
    const atBend = Math.max(3.2, Math.sqrt(grip / Math.abs(curve)));
    limit = Math.min(limit, Math.sqrt(atBend ** 2 + 2 * planningBrake * Math.max(0, distance - stride)));
  }
  const here = hereSum / Math.max(1, hereCount);
  // curve sign is measured in world x/z; the road's lateral axis is (-tz, tx).
  const amount = Math.abs(here) > .006 ? here * 27 : -ahead * 10;
  return { maxSpeed: limit, lateralMeters: Math.max(-.55, Math.min(.55, amount)) };
}

export function trimRideCornerSpeed(speed, limit, dt) {
  if (!(speed > limit)) return speed;
  return speed - Math.min(speed - limit, Math.max(0, dt) * Math.min(2.6, .9 + .55 * (speed - limit)));
}
