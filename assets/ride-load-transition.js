const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Evaluate slope in metres of progress, independent of GPS recording density or rider speed.
// Do not modify the source elevations, the renderer's tangent, or recorded rider watts.
export function sampleRideGrade(elevationAt, progressMeters, { endMeters = Infinity, windowMeters = 36 } = {}) {
  const d = clamp(Number.isFinite(progressMeters) ? progressMeters : 0, 0, endMeters);
  const a = Math.max(0, d - windowMeters / 2);
  const b = Math.min(endMeters, d + windowMeters / 2);
  if (!(b > a)) return 0;
  const change = elevationAt(b) - elevationAt(a);
  return Number.isFinite(change) ? 100 * change / (b - a) : 0;
}

export function trainerGradeTarget(gradePercent, intensity) {
  if (!Number.isFinite(gradePercent) || !Number.isFinite(intensity)) return 0;
  return clamp(gradePercent, -20, 20) * clamp(intensity, 0, 1) * (gradePercent < 0 ? 0.5 : 1);
}

// FTMS gradient has .01 percentage-point precision. At the 250ms command cadence,
// never change by more than .45 percentage points, including after a long browser stall.
export function nextTrainerGrade({ target, sent, acknowledgedAt, now, active }) {
  if (!active) return 0;
  const previous = Math.round((Number.isFinite(sent) ? sent : 0) * 100);
  const desired = Math.round((Number.isFinite(target) ? target : 0) * 100);
  const dtMs = Number.isFinite(acknowledgedAt) ? clamp(now - acknowledgedAt, 0, 250) : 250;
  const allowance = Math.floor(dtMs * .18 + 1e-8);
  return (previous + clamp(desired - previous, -allowance, allowance)) / 100;
}

// Standalone courses position the rider along a 3D spline. Keep that distance and
// the source/render points intact, but divide the change in height by projected
// horizontal travel so an authored climb keeps its physical grade.
export function createStandaloneGradeSampler(points, lengthMeters, { loop = false, windowMeters = 24 } = {}) {
  const count = points.length, spans = loop ? count : count - 1;
  if (count < 2 || !(lengthMeters > 0) || !(windowMeters > 0)) return () => 0;
  const horizontal = new Float64Array(spans + 1);
  for (let i = 1; i <= spans; i++) {
    const a = points[i - 1], b = points[i % count];
    horizontal[i] = horizontal[i - 1] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const planLength = horizontal[spans];
  const sample = (distance, along = false) => {
    const lap = loop ? Math.floor(distance / lengthMeters) : 0;
    const wrapped = loop ? distance - lap * lengthMeters : clamp(distance, 0, lengthMeters);
    const station = clamp(wrapped / lengthMeters * spans, 0, spans);
    const i = Math.min(spans - 1, Math.floor(station)), fraction = station - i;
    const a = along ? horizontal[i] : points[i].y;
    const b = along ? horizontal[i + 1] : points[(i + 1) % count].y;
    return a + (b - a) * fraction + (along ? lap * planLength : 0);
  };
  return progressMeters => {
    if (!Number.isFinite(progressMeters)) return 0;
    const d = loop ? progressMeters : clamp(progressMeters, 0, lengthMeters);
    const a = loop ? d - windowMeters / 2 : Math.max(0, d - windowMeters / 2);
    const b = loop ? d + windowMeters / 2 : Math.min(lengthMeters, d + windowMeters / 2);
    const delta = sample(b, true) - sample(a, true), rise = sample(b) - sample(a);
    return delta > 1e-6 && Number.isFinite(rise) ? 100 * rise / delta : 0;
  };
}
