/**
 * Visual-only cockpit response. High power is a posture cue, not a measurement
 * of the rider's position. This never changes speed, power or trainer commands.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ease = (value, target, dt, tau) => value + (target - value) * -Math.expm1(-dt / tau);
const validZones = zones => Array.isArray(zones) && zones.length === 6 &&
  zones.every((value, index) => Number.isFinite(value) && value > 0 && (!index || value > zones[index - 1]));

// A slow frame can delay sensor callbacks on the main thread. Allow one
// bounded frame of delay, while still rejecting stale readings after a pause.
export function isCockpitTelemetryFresh(now, sampleAt, frameSeconds, freshnessMs = 2600) {
  if (!Number.isFinite(now) || !Number.isFinite(sampleAt) || now < sampleAt) return false;
  const frameAllowance = Number.isFinite(frameSeconds) ? Math.min(6000, Math.max(0, frameSeconds) * 1000 + 750) : 0;
  return now - sampleAt <= Math.max(freshnessMs, frameAllowance);
}

export function createCockpitEffortMotion() {
  let short = null, long = null, highFor = 0, lowFor = 0, standing = false;
  let amount = 0, yaw = 0, brake = 0, phase = 0, swayAmount = 0;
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

    if (!valid) {
      short = long = null;
      highFor = lowFor = 0;
      standing = false;
    } else {
      if (short === null) short = long = powerWatts;
      short = ease(short, powerWatts, dt, .65);
      long = ease(long, powerWatts, dt, 14);
      // Enter only above the highest configured zone boundary. A lower
      // exit threshold prevents flicker around the boundary.
      const enterWatts = powerZoneBounds[5];
      const exitWatts = enterWatts - Math.max(5, enterWatts * .04);
      const pedaling = !cadenceKnown || cadence > 0;
      if (!standing) {
        highFor = short > enterWatts && pedaling ? highFor + dt : 0;
        if (highFor >= .45) {
          standing = true;
          lowFor = 0;
        }
      } else {
        lowFor = short < exitWatts || !pedaling ? lowFor + dt : 0;
        if (lowFor >= .65) {
          standing = false;
          highFor = lowFor = 0;
        }
      }
    }

    let targetAmount = 0;
    if (valid && standing) {
      const lower = powerZoneBounds[5];
      targetAmount = .82 + .18 * clamp((short - lower) / Math.max(1, lower * .25), 0, 1);
    }
    amount = animateCue ? ease(amount, targetAmount, dt, targetAmount > amount ? .65 : .7) : targetAmount;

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
    const rpm = cadenceKnown ? cadence : 80;
    if (animateCue) phase = (phase + dt * rpm * 2 * Math.PI / 60) % (2 * Math.PI);
    swayAmount = ease(swayAmount, animateCue && standing && amount >= .94 ? amount : 0, dt, .35);
    const sway = animateCue ? Math.sin(phase) * swayAmount : 0;
    return {
      standing: valid && standing, amount, shortPower: short, longPower: long,
      positionX: sway * .055, lift: .12 * amount, closer: .085 * amount,
      yaw: clamp(yaw, -.145, .145), roll: sway * .09,
      brakeLever: clamp(brake, 0, 1), brakeHud
    };
  }

  return { step };
}
