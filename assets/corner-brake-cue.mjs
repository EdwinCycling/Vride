// Forecast the same speed envelope used by previewRideCorner. Times are estimates
// at the current speed and planning deceleration; the active phase uses real trim.
const planningBrake = .65;
export function forecastCornerBraking(constraints, station, speed) {
  if (!Array.isArray(constraints) || !Number.isFinite(station) || !Number.isFinite(speed) || speed < 1)
    return null;
  let onset = Infinity, tightestLimit = Infinity, target = null;
  for (const point of constraints) {
    if (!Number.isFinite(point.station) || !Number.isFinite(point.targetSpeed) || point.targetSpeed <= 0) continue;
    const distance = Math.max(0, point.station - station);
    // Ignore cached samples already behind the rider.
    if (point.station < station - 6) continue;
    const limit = Math.sqrt(point.targetSpeed ** 2 + 2 * planningBrake * distance);
    if (limit < tightestLimit) {
      tightestLimit = limit;
      target = { distance, speed: point.targetSpeed };
    }
    if (speed > point.targetSpeed) {
      const brakingDistance = (speed ** 2 - point.targetSpeed ** 2) / (2 * planningBrake);
      onset = Math.min(onset, Math.max(0, distance - brakingDistance) / speed);
    }
  }
  if (!target || !Number.isFinite(onset)) return null;
  // Time to the limiting bend at the planned speed, or time to lose the
  // remaining speed if the bend has already started.
  const remaining = target.distance > 0
    ? 2 * target.distance / (speed + target.speed)
    : Math.max(0, speed - target.speed) / .85;
  return { onset, remaining: Math.max(.1, remaining) };
}

export function createCornerBrakeCue() {
  let braking = false, releaseFor = 0, finishedFor = 0;
  function step({ active = false, deceleration = 0, forecast = null, dt = 0 } = {}) {
    if (!active) {
      braking = false; releaseFor = finishedFor = 0;
      return null;
    }
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, .25)) : 0;
    const actual = Number.isFinite(deceleration) && deceleration > .015;
    if (actual) {
      braking = true; releaseFor = finishedFor = 0;
      return { phase: 'braking', seconds: forecast?.remaining ?? null };
    }
    if (braking) {
      releaseFor += dt;
      // Bridge single-frame gaps in the speed trim.
      if (releaseFor < .25) return { phase: 'braking', seconds: forecast?.remaining ?? null };
      braking = false; finishedFor = 1.2;
    }
    if (finishedFor > 0) {
      finishedFor = Math.max(0, finishedFor - dt);
      return { phase: 'finished', seconds: 0 };
    }
    if (forecast && forecast.onset > 0 && forecast.onset <= 5)
      return { phase: 'warning', seconds: forecast.onset };
    return null;
  }
  return { step };
}
