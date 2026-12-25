// Small, instanced lithic outcrops on the existing fictional Bay-Pienza cliff.
// This is visual dressing only: never displace terrain, road or bridge geometry.
const ZONE = { x: 10555, z: 5700, rx: 327, rz: 294 };
const IDS = ['bay-to-pienza-high', 'pienza-close'];
const rand = (i, j, k) => {
  let n = Math.imul(i + 85, 0x9e3779b1) + Math.imul(j + 211, 0x85ebca77) + Math.imul(k, 0xc2b2ae3d);
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};
export function planTuscanScree({ samples, nearest, ground, water = () => false, occupied = [] }) {
  if (!IDS.every((id) => samples.some((p) => p.segmentId === id))) return [];
  const result = [];
  for (let j = -17; j <= 17; j++)
    for (let i = -19; i <= 19; i++) {
      const x = ZONE.x + i * 17 + (rand(i, j, 1) - 0.5) * 15,
        z = ZONE.z + j * 17 + (rand(i, j, 2) - 0.5) * 15;
      if (Math.hypot((x - ZONE.x) / ZONE.rx, (z - ZONE.z) / ZONE.rz) > 0.97 || rand(i, j, 3) > 0.72) continue;
      const y = ground(x, z);
      if (!Number.isFinite(y) || y < 345 || y > 480) continue;
      const dx = (ground(x + 4, z) - ground(x - 4, z)) / 8,
        dz = (ground(x, z + 4) - ground(x, z - 4)) / 8,
        norm = Math.hypot(dx, 1, dz),
        slope = Math.hypot(dx, dz);
      if (!Number.isFinite(slope) || slope < 0.65 || slope > 3.7) continue;
      const length = 3.0 + Math.pow(rand(i, j, 4), 2) * 18,
        width = length * (0.5 + rand(i, j, 5) * 0.49),
        height = length * (0.16 + rand(i, j, 6) * 0.24),
        radius = Math.hypot(length, width, height) * 0.58;
      const road = nearest(x, z, 500);
      if (!road || road.d - radius < 90) continue;
      if (
        occupied.some(
          (o) => Math.hypot(x - o.x, z - o.z) < radius + (o.radius ?? Math.hypot(o.w ?? 0, o.d ?? 0) / 2) + 3
        ) ||
        result.some((o) => Math.hypot(x - o.x, z - o.z) < radius + o.radius + 4)
      )
        continue;
      let protectedArea = false,
        rough = false;
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.707, 0.707],
        [0.707, -0.707],
        [-0.707, 0.707],
        [-0.707, -0.707]
      ]) {
        const a = x + radius * u,
          b = z + radius * v,
          h = ground(a, b),
          n = nearest(a, b, 500);
        if (water(a, b) || !n || n.d < 88 || !Number.isFinite(h)) protectedArea = true;
        if (Math.abs(h - y - dx * radius * u - dz * radius * v) > Math.max(4, height * 1.35)) rough = true;
      }
      if (protectedArea || rough) continue;
      result.push({
        x,
        y,
        z,
        normal: { x: -dx / norm, y: 1 / norm, z: -dz / norm },
        length,
        width,
        height,
        radius,
        burial: height * 0.24,
        rotation: (rand(i, j, 7) - 0.5) * 0.75,
        tone: rand(i, j, 8),
        rank: rand(i, j, 9)
      });
    }
  return result.sort((a, b) => a.rank - b.rank).slice(0, 92);
}
export function mountTuscanScree(T, scene, stones, texture = null) {
  if (!stones.length) return null;
  const geo = new T.IcosahedronGeometry(1, 1),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      n = 0.88 + 0.1 * Math.sin(x * 11 + y * 15) * Math.cos(z * 8 - y * 7);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new T.InstancedMesh(
    geo,
    new T.MeshStandardMaterial({
      name: 'Tuscan limestone scree',
      color: 0xffffff,
      map: texture,
      roughness: 0.98,
      flatShading: true
    }),
    stones.length
  );
  mesh.name = 'Grounded Tuscan cliff outcrops';
  const q = new T.Quaternion(),
    r = new T.Quaternion(),
    normal = new T.Vector3(),
    v = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0),
    m = new T.Matrix4(),
    sc = new T.Vector3(),
    c = new T.Color();
  for (let i = 0; i < stones.length; i++) {
    const p = stones[i];
    normal.set(p.normal.x, p.normal.y, p.normal.z);
    q.setFromUnitVectors(axis, normal);
    r.setFromAxisAngle(axis, p.rotation);
    q.multiply(r);
    v.set(p.x, p.y, p.z).addScaledVector(normal, -p.burial);
    mesh.setMatrixAt(i, m.compose(v, q, sc.set(p.length * 0.5, p.height, p.width * 0.5)));
    const t = p.tone;
    c.setRGB(0.56 + 0.19 * t, 0.52 + 0.17 * t, 0.44 + 0.16 * t);
    mesh.setColorAt(i, c);
  }
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  let detail = 100;
  function setDetail(d) {
    detail = d;
    const rank = d >= 90 ? 1 : d >= 65 ? 0.72 : d >= 40 ? 0.4 : 0.22;
    mesh.count = stones.filter((p) => p.rank <= rank).length;
  }
  function update(x, z) {
    const range = detail >= 65 ? 1800 : 1250;
    mesh.visible = mesh.count > 0 && Math.hypot(x - ZONE.x, z - ZONE.z) < range;
  }
  return {
    setDetail,
    update,
    mesh,
    stats: () => ({
      stones: stones.length,
      visible: mesh.visible ? mesh.count : 0,
      triangles: (mesh.geometry.attributes.position.count / 3) * mesh.count
    })
  };
}
