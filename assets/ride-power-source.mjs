// Select one fresh power source for the ride. Separate sides are summed only
// when explicitly configured and both readings are fresh.
export const POWER_FRESH_MS = 2600;
export const POWER_CHANNELS = Object.freeze(['trainer:cps', 'trainer:ftms', 'meter:total', 'meter:left', 'meter:right']);

export function createRidePowerSource({ freshMs = POWER_FRESH_MS } = {}) {
  const channels = new Map();
  let mode = 'total', pairToken = {};
  const validChannel = key => POWER_CHANNELS.includes(key);
  const renewPair = key => { if (key === 'meter:left' || key === 'meter:right') pairToken = {}; };
  function connect(key, token, name = '') {
    if (!validChannel(key) || !token) return false;
    channels.set(key, { token, name, sample: null });
    renewPair(key);
    return true;
  }
  function disconnect(key, token) {
    const channel = channels.get(key);
    if (!channel || (token && channel.token !== token)) return false;
    channels.delete(key);
    renewPair(key);
    return true;
  }
  function observe(key, token, watts, at, balance = null) {
    const channel = channels.get(key);
    if (!channel || channel.token !== token || !Number.isFinite(watts) || !Number.isFinite(at) || at < 0 || (channel.sample && at < channel.sample.at)) return false;
    channel.sample = { watts: Math.max(0, watts), at, balance: Number.isFinite(balance) && balance >= 0 && balance <= 100 ? balance : null };
    return true;
  }
  function fresh(key, now) {
    const channel = channels.get(key), sample = channel?.sample;
    return sample && Number.isFinite(now) && now >= sample.at && now - sample.at <= freshMs ? { ...sample, token: channel.token, name: channel.name, source: key } : null;
  }
  function read(now) {
    let external = null;
    if (mode === 'total') external = fresh('meter:total', now);
    else {
      const left = fresh('meter:left', now), right = fresh('meter:right', now);
      if (left && right) {
        const watts = left.watts + right.watts;
        external = { watts, at: Math.min(left.at, right.at), token: pairToken, name: [left.name, right.name].filter(Boolean).join(' + '), source: 'meter:pair', balance: watts > 0 ? 100 * left.watts / watts : null };
      }
    }
    return external || fresh('trainer:cps', now) || fresh('trainer:ftms', now);
  }
  return Object.freeze({ connect, disconnect, observe, read, fresh,
    setMode(next) { if (!['total', 'split'].includes(next) || mode === next) return false; mode = next; pairToken = {}; return true; },
    getMode: () => mode
  });
}
