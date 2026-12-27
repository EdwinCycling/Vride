// Presentation budget only; existing roadside anchors, people counts and ride
// physics stay in the original deterministic route placement system.
export const HUMAN_MODEL_KEYS = Object.freeze(['clap', 'wave', 'feed']);
const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
export function humanLodPolicy(detail) {
  const n = clamp(detail);
  if (n < 35) return { cap: 0, radius: 0, release: 0 };
  let cap, radius;
  if (n < 50) {
    cap = 1;
    radius = 24 + (n - 35) * 0.3;
  } else if (n < 65) {
    cap = 2;
    radius = 30 + (n - 50) * 0.4;
  } else {
    cap = Math.min(6, 3 + Math.floor((n - 65) / 11));
    radius = 40 + (n - 65) * 0.52;
  }
  return { cap, radius, release: radius + 6 };
}
export function selectNearbyHumans(actors, origin, detail, isPrepared = () => false, limit = Infinity) {
  const p = humanLodPolicy(detail);
  const cap = Math.min(p.cap, Math.max(0, Number(limit) || 0));
  if (!cap || !origin || !Number.isFinite(origin.x + origin.z)) return [];
  return actors
    .map((actor, i) => {
      const spot = actor.spot,
        h = actor.human;
      if (!spot || !h || !HUMAN_MODEL_KEYS.includes(h.key) || !isPrepared(h.key,actor)) return null;
      const d = Math.hypot(spot.x - origin.x, spot.z - origin.z);
      if (!Number.isFinite(d) || d > (h.enabled ? p.release : p.radius)) return null;
      return { actor, i, rank: d - (h.enabled ? 1.5 : 0) - (h.key === 'feed' ? 1.5 : 0) };
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, cap)
    .map((p) => p.actor);
}
