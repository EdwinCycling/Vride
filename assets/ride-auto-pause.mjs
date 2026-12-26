/** Detect sustained standstill using fresh trainer measurements and virtual speed. */
export function createRideAutoPause() {
  let stoppedSince = null, armed = false, autoPausedAt = null;
  return {
    reset() { stoppedSince = null; armed = false; autoPausedAt = null; },
    clearStopTimer() { stoppedSince = null; },
    update({ now, active, paused, reason, connected, visible, speed, power, powerAt, cadence, cadenceAt, cadenceFreshMs = 3200 }) {
      if (!active) { this.reset(); return null; }
      if (!connected || !visible || !Number.isFinite(now)) { stoppedSince = null; return null; }
      const fresh = (value, at, ttl) => Number.isFinite(value) && Number.isFinite(at) && now >= at && now - at <= ttl;
      const powerFresh = fresh(power, powerAt, 2600);
      const cadenceFresh = fresh(cadence, cadenceAt, cadenceFreshMs);
      const powerPedaling = powerFresh && power > 5;
      const cadencePedaling = cadenceFresh && cadence > 5;
      if (paused) {
        stoppedSince = null;
        if (reason === 'auto' && autoPausedAt !== null &&
          ((powerPedaling && powerAt > autoPausedAt) || (cadencePedaling && cadenceAt > autoPausedAt))) {
          autoPausedAt = null;
          armed = true;
          return 'resume';
        }
        return null;
      }
      autoPausedAt = null;
      if (powerPedaling || cadencePedaling || (Number.isFinite(speed) && speed > .3)) armed = true;
      const stopped = armed && Number.isFinite(speed) && speed <= .3 &&
        (powerFresh || cadenceFresh) && !powerPedaling && !cadencePedaling;
      if (!stopped) { stoppedSince = null; return null; }
      if (stoppedSince === null || now < stoppedSince) stoppedSince = now;
      if (now - stoppedSince < 10000) return null;
      stoppedSince = null;
      autoPausedAt = now;
      return 'pause';
    }
  };
}
