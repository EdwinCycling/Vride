/**
 * Visual-only cockpit response. High power is a posture cue, not a measurement
 * of the rider's position. This never changes speed, power or trainer commands.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ease = (value, target, dt, tau) => value + (target - value) * -Math.expm1(-dt / tau);
const validZones = zones => Array.isArray(zones) && zones.length === 6 &&
  zones.every((value, index) => Number.isFinite(value) && value > 0 && (!index || value > zones[index - 1]));

// Limit both speed and acceleration so a change of power can reverse a
// partially extended cockpit without snapping its position or direction.
function advanceReach(position, velocity, extend, dt) {
  const rate = .1, acceleration = .25, desired = extend ? rate : -rate;
  const difference = desired - velocity;
  const ramp = Math.min(dt, Math.abs(difference) / acceleration);
  const change = Math.sign(difference) * acceleration;
  const next = position + velocity * ramp + .5 * change * ramp * ramp + desired * (dt - ramp);
  const speed = velocity + change * ramp;
  if (next <= 0) return [0, 0];
  if (next >= 1) return [1, 0];
  return [next, speed];
}

// A slow frame can delay sensor callbacks on the main thread. Allow one
// bounded frame of delay, while still rejecting stale readings after a pause.
export function isCockpitTelemetryFresh(now, sampleAt, frameSeconds, freshnessMs = 2600) {
  if (!Number.isFinite(now) || !Number.isFinite(sampleAt) || now < sampleAt) return false;
  const frameAllowance = Number.isFinite(frameSeconds) ? Math.min(6000, Math.max(0, frameSeconds) * 1000 + 750) : 0;
  return now - sampleAt <= Math.max(freshnessMs, frameAllowance);
}

export function createCockpitEffortMotion() {
  let short = null, long = null, standing = false;
  let reach = 0, reachSpeed = 0, yaw = 0, brake = 0, phase = 0, swayAmount = 0;
  let brakeEntry = null, brakeHold = 0, brakeHud = null;

  function step({
    powerWatts, powerZoneBounds = null, active = true, cockpit = true,
    reducedMotion = false, standingMode = 'auto', curvature = 0, aheadCurvature = 0,
    cornerTrimDecel = 0, speedBeforeTrim = null, speedAfterTrim = null,
    cadence = null, dt = 0
  } = {}) {
    // The cockpit follows elapsed time even when rendering is slow. The
    // physics loop separately caps its simulation step.
    dt = Number.isFinite(dt) ? clamp(dt, 0, 2.6) : 0;
    const enabled = active && cockpit && !reducedMotion;
    const cueEnabled = active && cockpit && standingMode !== 'off';
    const animateCue = cueEnabled && (!reducedMotion || standingMode === 'on');
    const valid = cueEnabled && typeof powerWatts === 'number' && Number.isFinite(powerWatts) &&
      powerWatts >= 0 && powerWatts <= 2500 && validZones(powerZoneBounds);
    const cadenceKnown = typeof cadence === 'number' && Number.isFinite(cadence) && cadence >= 0 && cadence <= 180;

    if (!valid) short = long = null;
    else {
      if (short === null) short = long = powerWatts;
      short = ease(short, powerWatts, dt, .65);
      long = ease(long, powerWatts, dt, 14);
    }
    // The configured highest zone drives the movement even on a steady plateau.
    standing = valid && powerWatts >= powerZoneBounds[5];
    if (!cueEnabled) { reach = reachSpeed = 0; }
    else if (!animateCue) { reach = standing ? 1 : 0; reachSpeed = 0; }
    else [reach, reachSpeed] = advanceReach(reach, reachSpeed, standing, dt);
    const amount = reach * reach * (3 - 2 * reach);

    const c = enabled && Number.isFinite(curvature) ? curvature : 0;
    const a = enabled && Number.isFinite(aheadCurvature) ? aheadCurvature : 0;
    // An opposite bend ahead must not yank the bars away from the current bend.
    const blend = Math.abs(c) < .003 ? .30 * a : .82 * c + .18 * (Math.sign(a) === Math.sign(c) ? a : c);
    yaw = ease(yaw, enabled ? clamp(-blend * 2.35, -.145, .145) : 0, dt, .26);
    const brakeTarget = enabled && Number.isFinite(cornerTrimDecel) ? clamp(cornerTrimDecel / 2.6, 0, 1) : 0;
    brake = ease(brake, brakeTarget, dt, brakeTarget > brake ? .12 : .30);

    // Only actual corner trim starts an episode. Grade-related speed changes
    // do not produce a braking message.
    const realTrim = active && cockpit && Number.isFinite(cornerTrimDecel) && cornerTrimDecel > .015 &&
      Number.isFinite(speedBeforeTrim) && speedBeforeTrim > 0 && Number.isFinite(speedAfterTrim) &&
      speedAfterTrim >= 0 && speedAfterTrim < speedBeforeTrim;
    if (!active || !cockpit) {
      brakeEntry = null;
      brakeHold = 0;
      brakeHud = null;
    } else if (realTrim) {
      if (brakeEntry === null) brakeEntry = speedBeforeTrim;
      const difference = Math.max(0, brakeEntry - speedAfterTrim);
      brakeHud = difference * 3.6 >= .1
        ? { visible: true, deltaKmh: difference * 3.6, percent: clamp(difference / brakeEntry * 100, 0, 100) }
        : null;
      brakeHold = 1.6;
    } else if (brakeHold > 0) {
      brakeHold = Math.max(0, brakeHold - dt);
      if (brakeHold === 0) {
        brakeEntry = null;
        brakeHud = null;
      }
    }

    if (!enabled && reducedMotion) {
      yaw = brake = 0;
    }
    // One full left/right cycle per crank revolution. Use an illustrative
    // cadence when the trainer supplies no fresh cadence.
    const rpm = cadenceKnown && cadence > 0 ? cadence : 80;
    if (animateCue) phase = (phase + dt * rpm * 2 * Math.PI / 60) % (2 * Math.PI);
    swayAmount = !animateCue ? 0 : ease(swayAmount, standing && reach >= 1 ? 1 : 0, dt, .35);
    const sway = animateCue ? Math.sin(phase) * swayAmount : 0;
    return {
      standing: valid && standing, amount, shortPower: short, longPower: long,
      positionX: sway * .035, lift: .06 * amount, extension: .14 * amount,
      yaw: clamp(yaw, -.145, .145), roll: sway * .09,
      brakeLever: clamp(brake, 0, 1), brakeHud
    };
  }

  return { step };
}
