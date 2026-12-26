// Horizontal racing line and virtual braking; no commands go to the trainer.
function signedCurvature(a, b, c) {
  if (!a || !b || !c) return 0;
  const ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z;
  const left = Math.hypot(ax, az), right = Math.hypot(bx, bz);
  if (left < 1 || right < 1) return 0;
  return Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / ((left + right) / 2);
}
const clip=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smoothstep=(a,b,x)=>{const t=clip((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function previewRideCorner(sample, station, speed) {
  const grip = 3.2, planningBrake = .65, stride = 6;
  let limit = Infinity, hereSum = 0, hereCount = 0, ahead = 0;
  const brakeConstraints = [];
  // Net planning deceleration is conservative on a steep descent, where
  // gravity consumes part of the virtual brake's actual per-frame trim.
  // Longer speed-dependent lookahead begins the speed envelope earlier.
  const look = Math.max(55, Math.min(195, Math.max(0, speed) * 9 + 30));
  let a = sample(station - stride), b = sample(station);
  for (let distance = 0; distance <= look; distance += stride) {
    const c = sample(station + distance + stride);
    const curve = signedCurvature(a, b, c);
    a = b; b = c;
    if (distance <= stride) { hereSum += curve; hereCount++; }
    else if (distance <= 36 && Math.abs(curve) > Math.abs(ahead)) ahead = curve;
    if (Math.abs(curve) < .008) continue;
    const atBend = Math.max(3.2, Math.sqrt(grip / Math.abs(curve)));
    brakeConstraints.push({ station: station + Math.max(0, distance - stride), targetSpeed: atBend });
    limit = Math.min(limit, Math.sqrt(atBend ** 2 + 2 * planningBrake * Math.max(0, distance - stride)));
  }
  const here = hereSum / Math.max(1, hereCount);
  // Smoothly transfer from outside anticipation to inside as the measured
  // bend arrives; no threshold jump between opposing lateral targets.
  const blend=smoothstep(.003,.018,Math.abs(here));
  const inside=clip(here*27,-.55,.55),outside=clip(-ahead*10,-.55,.55);
  return { maxSpeed: limit, lateralMeters: inside*blend+outside*(1-blend), curvature:here,aheadCurvature:ahead,brakeConstraints };
}
export function trimRideCornerSpeed(speed, limit, dt, naturalAcceleration = 0) {
  if (!(speed > limit) || !Number.isFinite(speed) || !Number.isFinite(limit) || !Number.isFinite(dt) || dt<=0) return speed;
  // The actual unbraked frame acceleration already includes gravity, power,
  // rolling and aero forces. Leaving it uncompensated makes the old trim stall
  // near its target on a steep descent. Request a modest NET deceleration and
  // compensate that measured acceleration, never the grade or trainer itself.
  const excess=speed-limit;
  const natural=Number.isFinite(naturalAcceleration)?clip(naturalAcceleration,-2,2):0;
  const trim=clip(natural+.85+.65*excess,0,2.6);
  return speed-Math.min(excess,dt*trim);
}
/** Reuse road geometry across nearby riders in a pack. Cache only the geometry;
 * each rider's limit is evaluated at their own station and speed. */
export function createSharedCornerLimit(sample) {
  const cache = new Map(), cell = 6;
  return station => {
    if (!Number.isFinite(station)) return Infinity;
    const bucket = Math.floor(station / cell) * cell;
    let points = cache.get(bucket);
    if (!points) {
      points = previewRideCorner(sample, bucket, 19).brakeConstraints;
      if (cache.size >= 512) cache.delete(cache.keys().next().value);
      cache.set(bucket, points);
    }
    let limit = Infinity;
    for (const point of points) {
      if (point.station < station - cell) continue;
      const distance = Math.max(0, point.station - station);
      limit = Math.min(limit, Math.sqrt(point.targetSpeed ** 2 + 2 * .65 * distance));
    }
    return limit;
  };
}
/** Lateral response bound in metres/s, independent of render frame rate. Road
 * clearance and other riders still override the resulting visual race line. */
export function stepRideCornerOffset(current,target,dt){
  if(!Number.isFinite(current)||!Number.isFinite(target)||!Number.isFinite(dt)||dt<=0)return Number.isFinite(current)?current:0;
  const elapsed=Math.min(dt,.1),delta=clip(target,-.55,.55)-clip(current,-.55,.55);
  const desired=delta*(-Math.expm1(-elapsed/.32));
  return clip(current+clip(desired,-.78*elapsed,.78*elapsed),-.55,.55);
}
