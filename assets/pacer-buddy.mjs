const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function pacerBuddyState({ enabled, regrouping, gap, playerSpeed }) {
  const active = enabled === true && (regrouping ? gap > 8 : gap >= 200);
  if (!active) return { regrouping: false, targetSpeed: null };
  const speed = Math.max(0, Number(playerSpeed) || 0);
  const closingSpeed = Math.min(2, speed * .25, Math.max(0, (gap - 5) * .12));
  // Keep rolling slowly when the rider has stopped. Catch-up resumes once
  // the rider moves faster than the buddy.
  return { regrouping: true, targetSpeed: Math.max(.5, speed - closingSpeed) };
}

export function pacerBuddyPower({ speed, targetSpeed, coastSpeed, poweredSpeed, baseWatts, dt }) {
  if (!(dt > 0)) return baseWatts;
  if (!(poweredSpeed > coastSpeed)) return targetSpeed < speed ? 0 : baseWatts;
  const acceleration = clamp((targetSpeed - speed) * .55, -.9, .7);
  const desiredSpeed = Math.max(0, speed + acceleration * dt);
  return baseWatts * clamp((desiredSpeed - coastSpeed) / (poweredSpeed - coastSpeed), 0, 1);
}

export function pacerBuddySpeed({ speed, freeSpeed, targetSpeed, dt }) {
  if (!(dt > 0)) return freeSpeed;
  const acceleration = clamp((targetSpeed - speed) * .55, -.9, .7);
  const desiredSpeed = Math.max(0, speed + acceleration * dt);
  // Brake progressively on descents without increasing the natural speed.
  return Math.min(freeSpeed, Math.max(desiredSpeed, freeSpeed - 2.2 * dt));
}
