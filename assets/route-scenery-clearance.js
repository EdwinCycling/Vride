// Only narrow low branches that sweep into the cycling corridor. Keep the
// trunk, tree height and distant canopy in their original positions.
export function roadsideCrownFactor(road,baseY,lowBranchY,topY,radius,halfWidth) {
  if (!road || !(radius>0) || baseY+lowBranchY>road.y+3.1 || baseY+topY<road.y) return 1;
  const space=road.d-halfWidth-.15;
  return Math.min(1,Math.max(0,space/radius));
}

// Visual scenery placement guard. A grass instance is rejected if its footprint
// intersects the swept native road ribbon. This is placement-only: no road,
// terrain, rider, or physics geometry is changed.
export function makeRoadRibbonClearance(points, { halfWidth = 3.5, bladeRadius = 0.5, margin = 0.2, cellSize = 8, closed = false } = {}) {
  if (!Array.isArray(points) || points.length < 2) throw new TypeError('at least two road points required');
  if (!(halfWidth > 0) || bladeRadius < 0 || margin < 0 || !(cellSize > 0)) throw new RangeError('invalid clearance dimensions');
  const grid = new Map(), inv = 1 / cellSize, key = (x, z) => `${x},${z}`;
  const segments = [];
  const add = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
    if (len2 < 1e-8) return;
    const seg = { ax: a.x, az: a.z, dx, dz, len2, limit: halfWidth + bladeRadius + margin };
    const minX = Math.floor((Math.min(a.x, b.x) - seg.limit) * inv), maxX = Math.floor((Math.max(a.x, b.x) + seg.limit) * inv);
    const minZ = Math.floor((Math.min(a.z, b.z) - seg.limit) * inv), maxZ = Math.floor((Math.max(a.z, b.z) + seg.limit) * inv);
    const id = segments.push(seg) - 1;
    for (let iz = minZ; iz <= maxZ; iz++) for (let ix = minX; ix <= maxX; ix++) {
      const k = key(ix, iz); let ids = grid.get(k); if (!ids) grid.set(k, ids = []); ids.push(id);
    }
  };
  for (let i = 0; i + 1 < points.length; i++) add(points[i], points[i + 1]);
  if (closed) add(points.at(-1), points[0]);
  const blocks = (x, z, extraRadius = 0) => {
    const ix = Math.floor(x * inv), iz = Math.floor(z * inv);
    // Segments are already inserted into every cell touched by their guarded AABB.
    // Normal static tuft queries need only one populated cell, no per-instance Set.
    let ids=grid.get(key(ix,iz))||[];
    if(extraRadius>0){const scan=Math.ceil(extraRadius/cellSize);ids=new Set();for(let zz=iz-scan;zz<=iz+scan;zz++)for(let xx=ix-scan;xx<=ix+scan;xx++)for(const id of grid.get(key(xx,zz))||[])ids.add(id);}
    for (const id of ids) {
      const s = segments[id], t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.len2));
      const px = s.ax + s.dx * t, pz = s.az + s.dz * t, limit = s.limit + extraRadius;
      if ((x - px) ** 2 + (z - pz) ** 2 < limit * limit) return true;
    }
    return false;
  };
  return { blocks, segmentCount: segments.length, halfWidth, bladeRadius, margin, cellSize };
}
