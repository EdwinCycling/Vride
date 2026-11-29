/** Exact, flat one-kilometre stadium oval and elapsed-distance lap timing. */

export const TRACK_LAP_LENGTH_METERS = 1000;
export const TRACK_STRAIGHT_LENGTH_METERS = 250;
export const TRACK_TURN_RADIUS_METERS = TRACK_STRAIGHT_LENGTH_METERS / Math.PI;

function wrap01(value) {
  return ((value % 1) + 1) % 1;
}

/**
 * Build an exact-arc-length stadium curve compatible with the Three.js Curve API.
 * Its centerline is two 250 m straights and two semicircles; grade is always 0.
 *
 * `getPointAt(u)` maps directly to distance fraction `u`, avoiding Three.js's
 * chord-length approximation for the curve's 1,000 m circumference.
 */
export function createOneKmOvalCurve(THREE) {
  if (!THREE?.Curve || !THREE?.Vector3) {
    throw new TypeError('A Three.js namespace with Curve and Vector3 is required.');
  }

  const length = TRACK_LAP_LENGTH_METERS;
  const straight = TRACK_STRAIGHT_LENGTH_METERS;
  const radius = TRACK_TURN_RADIUS_METERS;
  const halfStraight = straight / 2;
  const rightArcEnd = straight + Math.PI * radius;
  const topStraightEnd = rightArcEnd + straight;

  class OneKmOvalCurve extends THREE.Curve {
    getLength() {
      return length;
    }

    getPoint(t, target = new THREE.Vector3()) {
      const distance = wrap01(t) * length;
      let x;
      let z;

      if (distance < straight) {
        x = -halfStraight + distance;
        z = radius;
      } else if (distance < rightArcEnd) {
        const angle = Math.PI / 2 - (distance - straight) / radius;
        x = halfStraight + radius * Math.cos(angle);
        z = radius * Math.sin(angle);
      } else if (distance < topStraightEnd) {
        x = halfStraight - (distance - rightArcEnd);
        z = -radius;
      } else {
        const angle = -Math.PI / 2 - (distance - topStraightEnd) / radius;
        x = -halfStraight + radius * Math.cos(angle);
        z = radius * Math.sin(angle);
      }

      return target.set(x, 0, z);
    }

    /** This curve is parameterized by true distance, so arc-length lookup is identity. */
    getPointAt(u, target = new THREE.Vector3()) {
      return this.getPoint(u, target);
    }

    getPoints(divisions = 5) {
      return Array.from({ length: divisions + 1 }, (_, index) => this.getPoint(index / divisions));
    }

    getSpacedPoints(divisions = 5) {
      return this.getPoints(divisions);
    }

    getTangent(t, target = new THREE.Vector3()) {
      const distance = wrap01(t) * length;
      let x;
      let z;

      if (distance < straight) {
        x = 1;
        z = 0;
      } else if (distance < rightArcEnd) {
        const angle = Math.PI / 2 - (distance - straight) / radius;
        x = Math.sin(angle);
        z = -Math.cos(angle);
      } else if (distance < topStraightEnd) {
        x = -1;
        z = 0;
      } else {
        const angle = -Math.PI / 2 - (distance - topStraightEnd) / radius;
        x = Math.sin(angle);
        z = -Math.cos(angle);
      }

      return target.set(x, 0, z).normalize();
    }

    getTangentAt(u, target = new THREE.Vector3()) {
      return this.getTangent(u, target);
    }
  }

  const curve = new OneKmOvalCurve();
  curve.arcLengthDivisions = 4000;
  return curve;
}

/**
 * Create serializable lap-timing state. `distanceMeters` is cumulative ridden
 * distance, not wrapped course position, so teleporting to a route point does
 * not make a lap. Paused updates advance only the sampling baseline.
 */
export function createLapTimingState({
  lapLengthMeters = TRACK_LAP_LENGTH_METERS,
  maxAverageSpeedMps = 45,
  jumpToleranceMeters = 8
} = {}) {
  if (!Number.isFinite(lapLengthMeters) || lapLengthMeters <= 0) {
    throw new RangeError('lapLengthMeters must be a positive finite number.');
  }
  if (!Number.isFinite(maxAverageSpeedMps) || maxAverageSpeedMps <= 0) {
    throw new RangeError('maxAverageSpeedMps must be a positive finite number.');
  }
  if (!Number.isFinite(jumpToleranceMeters) || jumpToleranceMeters < 0) {
    throw new RangeError('jumpToleranceMeters must be a finite non-negative number.');
  }

  return {
    lapLengthMeters,
    maxAverageSpeedMps,
    jumpToleranceMeters,
    completedLaps: 0,
    lapTimesSeconds: [],
    lapStartElapsedSeconds: 0,
    verifiedDistanceMeters: 0,
    lastDistanceMeters: 0,
    lastElapsedSeconds: 0,
    ignoredJumps: 0
  };
}

function copyBaseline(state, distanceMeters, elapsedSeconds, additions = {}) {
  return {
    ...state,
    ...additions,
    lastDistanceMeters: distanceMeters,
    lastElapsedSeconds: elapsedSeconds
  };
}

/**
 * Purely update lap timing from cumulative distance and active ride elapsed time.
 * Returns `{ state, completed }`; `completed` contains new `{ lap, seconds }`
 * records. Large distance discontinuities are ignored and re-baselined without
 * advancing the separate verified-distance counter used for lap crossings.
 */
export function updateLapTiming(state, {
  distanceMeters,
  elapsedSeconds,
  paused = false
} = {}) {
  if (!state || !Number.isFinite(state.lapLengthMeters) || !Array.isArray(state.lapTimesSeconds)) {
    throw new TypeError('A lap-timing state from createLapTimingState is required.');
  }
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0 ||
      !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    return { state, completed: [] };
  }

  const distance = distanceMeters;
  const elapsed = elapsedSeconds;
  if (paused || distance < state.lastDistanceMeters || elapsed < state.lastElapsedSeconds) {
    return { state: copyBaseline(state, distance, elapsed), completed: [] };
  }

  const distanceDelta = distance - state.lastDistanceMeters;
  const elapsedDelta = elapsed - state.lastElapsedSeconds;
  const plausibleDistance = state.maxAverageSpeedMps * elapsedDelta + state.jumpToleranceMeters;
  if (distanceDelta > plausibleDistance) {
    return {
      state: copyBaseline(state, distance, elapsed, { ignoredJumps: state.ignoredJumps + 1 }),
      completed: []
    };
  }

  const verifiedDistance = state.verifiedDistanceMeters + distanceDelta;
  const completed = [];
  let laps = state.completedLaps;
  let lapStartElapsed = state.lapStartElapsedSeconds;
  let lapTimes = state.lapTimesSeconds;

  while (verifiedDistance >= (laps + 1) * state.lapLengthMeters && distanceDelta > 0) {
    const crossingDistance = (laps + 1) * state.lapLengthMeters;
    const fraction = Math.max(0, Math.min(1,
      (crossingDistance - state.verifiedDistanceMeters) / distanceDelta));
    const crossingElapsed = state.lastElapsedSeconds + elapsedDelta * fraction;
    const seconds = Math.max(0, crossingElapsed - lapStartElapsed);
    const record = { lap: laps + 1, seconds };

    completed.push(record);
    lapTimes = [...lapTimes, seconds];
    laps += 1;
    lapStartElapsed = crossingElapsed;
  }

  return {
    state: copyBaseline(state, distance, elapsed, {
      completedLaps: laps,
      lapStartElapsedSeconds: lapStartElapsed,
      verifiedDistanceMeters: verifiedDistance,
      lapTimesSeconds: lapTimes
    }),
    completed
  };
}

/** Return values ready for a HUD without formatting or mutating the source state. */
export function getLapTimingSnapshot(state, elapsedSeconds) {
  if (!state || !Array.isArray(state.lapTimesSeconds)) {
    throw new TypeError('A lap-timing state from createLapTimingState is required.');
  }

  const safeElapsed = Number.isFinite(elapsedSeconds) && elapsedSeconds >= 0
    ? elapsedSeconds
    : state.lastElapsedSeconds;
  const lapTimesSeconds = [...state.lapTimesSeconds];
  const bestLapSeconds = lapTimesSeconds.length ? Math.min(...lapTimesSeconds) : null;
  return {
    currentLap: state.completedLaps + 1,
    currentLapElapsedSeconds: Math.max(0, safeElapsed - state.lapStartElapsedSeconds),
    completedLaps: state.completedLaps,
    lastLapSeconds: lapTimesSeconds.at(-1) ?? null,
    bestLapSeconds,
    lapTimesSeconds
  };
}

/** Convert a lap duration to a tabular-friendly `m:ss.d` display string. */
export function formatLapTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const tenths = Math.floor(seconds * 10 + 1e-7);
  const minutes = Math.floor(tenths / 600);
  const wholeSeconds = Math.floor((tenths % 600) / 10);
  const tenth = tenths % 10;
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')}.${tenth}`;
}
