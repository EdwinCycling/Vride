// Visual-only roadside props for the two existing Stelvio AI guard locations.
// This does not model crash containment or certify actual roadside infrastructure.
const IDs = new Set(['stelvio-ai-climb', 'stelvio-ridge-continuation']);
const OFFSET = 4.65,
  LENGTH = 3.36,
  HALF_DEPTH = 0.16,
  MIN_ROAD = 4.25;
export function planStelvioGuardrail({ segmentId, station, center, index, groundHeight }) {
  if (!IDs.has(segmentId) || !center || !Number.isFinite(station)) return null;
  const { x, y, z, tx, tz } = center,
    n = Math.hypot(tx, tz);
  if (![x, y, z, tx, tz, n].every(Number.isFinite) || n < 0.001) return null;
  const dx = tx / n,
    dz = tz / n,
    rx = -dz,
    rz = dx;
  const sides = [-1, 1]
    .map((side) => {
      const sample = (along, offset) => {
        const xx = x + dx * along + rx * offset * side,
          zz = z + dz * along + rz * offset * side;
        return { x: xx, z: zz, y: groundHeight(xx, zz, y) };
      };
      const q = sample(0, OFFSET),
        outer = sample(0, OFFSET + 2.5),
        drop = q.y - outer.y;
      if (!Number.isFinite(drop) || drop < 0.35) return null;
      let minRoadDistance = Infinity;
      for (let i = 0; i <= 8; i++)
        for (const lateral of [-HALF_DEPTH, 0, HALF_DEPTH]) {
          const p = sample((i / 8 - 0.5) * LENGTH, OFFSET + lateral),
            near = index.nearest(p.x, p.z, 20),
            source = near && index.points[near.i];
          if (
            !source ||
            source.segmentId !== segmentId ||
            Math.abs(near.segmentProgressMeters - station) > 14 ||
            near.d < MIN_ROAD ||
            near.d > 5.3 ||
            !Number.isFinite(p.y) ||
            Math.abs(p.y - near.y) > 1.2
          )
            return null;
          minRoadDistance = Math.min(minRoadDistance, near.d);
        }
      const feet = [sample(-LENGTH / 4, OFFSET), sample(LENGTH / 4, OFFSET)];
      const a = sample(-LENGTH / 2, OFFSET),
        b = sample(LENGTH / 2, OFFSET),
        mid = sample(0, OFFSET);
      if (
        !Number.isFinite(a.y + b.y + mid.y) ||
        feet.some(
          (foot, i) => !Number.isFinite(foot.y) || Math.abs(foot.y - (a.y + (b.y - a.y) * (0.25 + 0.5 * i))) > 0.09
        ) ||
        Math.abs(mid.y - y) > 0.62 ||
        Math.abs(a.y - b.y) > LENGTH * 0.22 ||
        Math.abs(mid.y - (a.y + b.y) / 2) > 0.15
      )
        return null;
      return { segmentId, station, side, a, b, mid, feet, length: LENGTH, drop, minRoadDistance };
    })
    .filter(Boolean)
    .sort((a, b) => b.drop - a.drop);
  return sides[0] ?? null;
}

// Extend a short straight section only as far as the actual verge supports it.
// Each panel has its own pitch and two inset posts. Keep the centre first so
// every prefix of the instance list remains connected when detail decreases.
export function planStelvioGuardrailRun(options) {
  const centre = planStelvioGuardrail(options);
  if (!centre) return [];
  const { center, index, segmentId } = options;
  const n = Math.hypot(center.tx, center.tz);
  const panels = [centre],
    ends = new Map([
      [-1, centre.a],
      [1, centre.b]
    ]);
  for (let step = 1; step <= 4 && ends.size; step++) {
    for (const [direction, end] of ends) {
      const along = (direction * step * LENGTH) / n;
      const x = center.x + center.tx * along,
        z = center.z + center.tz * along;
      const near = index.nearest(x, z, 2);
      if (
        !near ||
        near.d > 0.35 ||
        index.points[near.i]?.segmentId !== segmentId ||
        Math.abs(near.segmentProgressMeters - options.station) > 2 * step * LENGTH + 2
      ) {
        ends.delete(direction);
        continue;
      }
      const panel = planStelvioGuardrail({
        ...options,
        station: near.segmentProgressMeters,
        center: { ...center, x, y: near.y, z }
      });
      const join = direction > 0 ? panel?.a : panel?.b;
      if (!panel || panel.side !== centre.side || Math.abs(join.y - end.y) > 0.01) {
        ends.delete(direction);
        continue;
      }
      panels.push(panel);
      ends.set(direction, direction > 0 ? panel.b : panel.a);
    }
  }
  return panels;
}
