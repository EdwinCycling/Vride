import { buildNearTreeGeometry } from '../../near-tree-lod.mjs';
// cameraGroundContext contains [absolute station, east, terrain elevation, south].
// Keep the camera above a known point even on a hairpin. A long chord through
// the mountain can face across the valley instead of into the next bend.
export function landscapeView(points, step, reverse, low) {
  const last = points.length - 1;
  const index = Math.max(0, Math.min(last, Math.round(step)));
  const n = reverse ? last - index : index;
  const p = points[n],
    sign = reverse ? -1 : 1;
  const sample = (offset) => points[Math.max(0, Math.min(last, n + sign * offset))];
  const a = sample(low ? -1 : -3),
    b = sample(low ? 3 : 7);
  let dx = b[1] - a[1],
    dz = b[3] - a[3];
  if (Math.hypot(dx, dz) < 1) {
    dx = sample(1)[1] - sample(-1)[1];
    dz = sample(1)[3] - sample(-1)[3];
  }
  const length = Math.hypot(dx, dz) || 1;
  const look = low ? 56 : 125,
    altitude = low ? 14 : 44;
  const rise = Math.max(-0.12, Math.min(0.12, (b[2] - a[2]) / length));
  return {
    p,
    eye: [p[1], p[2] + altitude, p[3]],
    target: [p[1] + (dx / length) * look, p[2] + look * rise + 3, p[3] + (dz / length) * look]
  };
}
// Actual source assets arrive hash-verified from the host. XOR codec is byte-exact, never quantizes source positions.
export async function mountBzScenery({
  THREE,
  scene,
  camera,
  renderer,
  preview,
  direction,
  decode: inflate,
  json,
  tex,
  root,
  stage,
  controls,
  el,
  disposed
}) {
  const dir = preview.id;
  if (!['bz-east-detail', 'bz-west-detail'].includes(dir)) throw Error('Unknown BZ source window');
  const d = json(dir + '.json');
  if (
    d.roadZ !== null ||
    d.sourceRoadDeckZ !== null ||
    d.roadPhysicsEnabled ||
    d.publicActivation ||
    !d.portablePublicSafeVisualOnly ||
    !d.sourceBoundaryDiscrepancyHold ||
    !d.originalNativeNearGeometryUnchanged
  )
    throw Error('BZ source visual gate');
  async function decode(s) {
    if (typeof s === 'string') return inflate(s);
    if (!s || s.codec !== 'xor32' || ![1, 3].includes(s.stride) || typeof s.data !== 'string')
      throw Error('Unknown exact source codec');
    const raw = await inflate(s.data);
    if (raw.byteLength % 4) throw Error('Exact source codec size');
    const u = new Uint32Array(raw);
    for (let i = s.stride; i < u.length; i++) u[i] ^= u[i - s.stride];
    return raw;
  }
  const sky = document.createElement('canvas');
  sky.width = 2;
  sky.height = 256;
  const skyPaint = sky.getContext('2d'),
    gradient = skyPaint.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#548fc8');
  gradient.addColorStop(0.42, '#afd5eb');
  gradient.addColorStop(0.65, '#ecede2');
  gradient.addColorStop(1, '#d7e3e7');
  skyPaint.fillStyle = gradient;
  skyPaint.fillRect(0, 0, 2, 256);
  scene.background = new THREE.CanvasTexture(sky);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.fog = new THREE.FogExp2(0xc9dce6, 0.00036);
  camera.far = 6000;
  camera.updateProjectionMatrix();
  const groundTexture = await tex(dir + '.jpg'),
    mat = new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 0.98, side: THREE.DoubleSide }),
    [left, bottom, right, top] = d.sourceTextureBounds,
    [E, N] = d.originEN;
  const uv = (x, z) => [(x + E - left) / (right - left), (N - z - bottom) / (top - bottom)],
    ground = [];
  let totalV = 0,
    totalT = 0;
  function geom(p, idx, uvFn) {
    const g = new THREE.BufferGeometry(),
      uv = new Float32Array((p.length / 3) * 2);
    for (let i = 0; i < p.length; i += 3) uv.set(uvFn(p[i], p[i + 2], p[i + 1]), (i / 3) * 2);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (idx) g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
  for (const c of d.chunks) {
    if (disposed()) throw Error('Preview gesloten');
    const [p, i] = await Promise.all([decode(c.positions), decode(c.indices)]).then(([a, b]) => [
      new Float32Array(a),
      new Uint32Array(b)
    ]);
    if (p.length !== c.vertexCount * 3 || i.length !== c.triangleCount * 3) throw Error('Source chunk mesh gate');
    const m = new THREE.Mesh(geom(p, i, uv), mat);
    scene.add(m);
    ground.push(m);
    totalV += p.length / 3;
    totalT += i.length / 3;
  }
  if (totalV !== d.meshVertices || totalT !== d.meshTriangles) throw Error('Native source aggregate mismatch');
  const farMeta = json(dir + '-far-context.json');
  if (
    farMeta.roadZ !== null ||
    farMeta.roadPhysicsEnabled ||
    farMeta.publicActivation ||
    !farMeta.sourceShapePreserved
  )
    throw Error('Far context source gate');
  const farTexture = await tex('bz-tin-far-8m.jpg');
  const [fl, fb, fr, ft] = farMeta.sourcePhotoBoundsEPSG32632,
    farMat = new THREE.MeshStandardMaterial({ map: farTexture, roughness: 0.98, side: THREE.DoubleSide }),
    farUv = (x, z) => [(x + E - fl) / (fr - fl), (N - z - fb) / (ft - fb)];
  let farTriangles = 0;
  for (const c of farMeta.farChunks) {
    if (disposed()) throw Error('Preview gesloten');
    const [p, i] = await Promise.all([decode(c.positions), decode(c.indices)]).then(([a, b]) => [
      new Float32Array(a),
      new Uint32Array(b)
    ]);
    const g = geom(p, i, farUv),
      m = new THREE.Mesh(g, farMat);
    m.name = 'Separate national TINITALY 10m source sampled adaptively 10–80m, render clipped outside BZ source';
    scene.add(m);
    farTriangles += i.length / 3;
  }
  if (farTriangles !== farMeta.farTriangles) throw Error('Far source aggregate mismatch');
  // Simple authored regional surface kit, actual footprint location not actual facade/roof construction.
  function authoredTex(mode) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const colors = {
      plaster: ['#c9bba3', '#e2d5be'],
      wood: ['#83715b', '#6f604d'],
      roof: ['#675d51', '#837360'],
      stone: ['#80796e', '#b4a994']
    }[mode];
    g.fillStyle = colors[0];
    g.fillRect(0, 0, 128, 128);
    let s = 5678;
    const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (mode === 'plaster') {
      // Repeating Alpine plaster, timber trim, inset windows and painted shutters.
      g.fillStyle = '#775843';
      g.fillRect(0, 0, 128, 8);
      g.fillStyle = '#ad977c';
      g.fillRect(0, 8, 128, 3);
      for (const x of [18, 82]) {
        g.fillStyle = '#af9c80';
        g.fillRect(x - 3, 35, 34, 57);
        g.fillStyle = '#49382e';
        g.fillRect(x, 38, 28, 48);
        g.fillStyle = '#435867';
        g.fillRect(x + 3, 41, 22, 42);
        g.fillStyle = '#96a9b0';
        g.fillRect(x + 4, 42, 20, 11);
        g.fillStyle = '#e7d8bb';
        g.fillRect(x + 13, 41, 2, 42);
        g.fillRect(x + 3, 57, 22, 2);
        g.fillStyle = '#51614b';
        g.fillRect(x - 12, 38, 10, 48);
        g.fillRect(x + 30, 38, 10, 48);
        g.fillStyle = '#805e44';
        g.fillRect(x - 4, 86, 36, 5);
      }
    } else {
      for (let y = 0; y < 128; y += mode === 'roof' ? 8 : 13)
        for (let x = -(Math.floor(y / 8) % 2) * 8; x < 128; x += 18) {
          g.fillStyle = colors[1];
          g.globalAlpha = 0.5 + rand() * 0.45;
          g.fillRect(x + 1, y + 1, 16, mode === 'roof' ? 6 : 11);
        }
      g.globalAlpha = 1;
    }
    for (let i = 0; i < 1000; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.09)';
      g.fillRect(rand() * 128, rand() * 128, 2, 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  const tx = {
    plaster: authoredTex('plaster'),
    wood: authoredTex('wood'),
    roof: authoredTex('roof'),
    stone: authoredTex('stone')
  };
  let wallCount = 0,
    roofCount = 0;
  for (const m of d.buildingMaterials) {
    const p = new Float32Array(await decode(m.wallPositions)),
      q = new Float32Array(await decode(m.roofPositions));
    if (p.length !== m.wallVertices * 3 || q.length !== m.roofVertices * 3)
      throw Error('Derived building mesh mismatch');
    const wallMat = new THREE.MeshStandardMaterial({
        map: tx[m.use === 'agriculture' ? 'wood' : m.use === 'industrial' ? 'stone' : 'plaster'],
        roughness: 0.98,
        side: THREE.DoubleSide
      }),
      roofMat = new THREE.MeshStandardMaterial({
        map: tx.roof,
        color: m.use === 'industrial' ? 0x999d9f : m.use === 'commerceAndServices' ? 0xc9a48c : 0xffffff,
        roughness: 0.94,
        side: THREE.DoubleSide
      });
    const a = new THREE.Mesh(
        geom(p, null, (x, z, y) => [x / 5, y / 3]),
        wallMat
      ),
      b = new THREE.Mesh(
        geom(q, null, (x, z) => [x / 2, z / 2]),
        roofMat
      ); // Choose the dominant horizontal side per wall triangle so diagonal
    // facades cannot collapse to a single vertical stripe.
    const uvs = a.geometry.attributes.uv,
      normals = a.geometry.attributes.normal;
    for (let i = 0; i < normals.count; i += 3) {
      const axis = Math.abs(normals.getX(i)) > Math.abs(normals.getZ(i)) ? 2 : 0;
      for (let j = i; j < i + 3; j++) uvs.setX(j, p[j * 3 + axis] / 5);
    }
    a.name = 'Representative authored ' + m.use + ' walls on actual footprint';
    b.name = 'Representative authored roof; measured current height unknown';
    scene.add(a, b);
    wallCount += p.length / 9;
    roofCount += q.length / 9;
  }
  const instances = d.vegetation.map((v) => ({
    x: v[0],
    y: v[1],
    z: v[2],
    kind: v[3],
    h: v[4],
    rot: v[5],
    sourceId: v[6],
    classCode: v[7]
  }));
  const expected = { conifer: 31500, 'dwarf-pine': 31400, rock: 41000, scree: 42000, 'tree-line': 31600 };
  if (instances.some((v) => expected[v.kind] !== v.classCode)) throw Error('Source landcover class mismatch');
  const tmp = new THREE.Matrix4(),
    P = new THREE.Vector3(),
    Q = new THREE.Quaternion(),
    S = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  function inst(geo, mat, arr, fn, name) {
    const m = new THREE.InstancedMesh(geo, mat, arr.length);
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i],
        a = fn(v, i);
      P.set(v.x + (a.dx || 0), v.y + (a.dy || 0), v.z + (a.dz || 0));
      Q.setFromAxisAngle(up, v.rot + (a.rot || 0));
      S.set(a.sx, a.sy, a.sz);
      m.setMatrixAt(i, tmp.compose(P, Q, S));
    }
    m.computeBoundingSphere();
    m.name = name;
    scene.add(m);
    return m;
  }
  const trees = instances.filter((v) => v.kind === 'conifer' || v.kind === 'tree-line'),
    dwarf = instances.filter((v) => v.kind === 'dwarf-pine'),
    rock = instances.filter((v) => v.kind === 'rock' || v.kind === 'scree');
  const leaf = new THREE.MeshStandardMaterial({ color: 0x526448, roughness: 1 }),
    trunk = new THREE.MeshStandardMaterial({ color: 0x71614c, roughness: 1 });
  const tier = new THREE.ConeGeometry(1, 1, 12, 2).translate(0, 0.5, 0),
    tierP = tier.attributes.position;
  for (let i = 0; i < tierP.count; i++) {
    const x = tierP.getX(i),
      z = tierP.getZ(i),
      a = Math.atan2(z, x),
      f = 1 + 0.13 * Math.sin(5 * a) + 0.08 * Math.sin(9 * a);
    tierP.setX(i, x * f);
    tierP.setZ(i, z * f);
  }
  tier.computeVertexNormals();
  const trunkGeo = new THREE.CylinderGeometry(0.065, 0.14, 1, 7).translate(0, 0.5, 0);
  const cheap = [
    inst(
      trunkGeo,
      trunk,
      trees,
      (v) => ({ sx: v.h * 0.09, sy: v.h, sz: v.h * 0.09 }),
      'Authored source-class tree trunks'
    )
  ];
  for (let i = 0; i < 6; i++) {
    const f = i / 6;
    cheap.push(
      inst(
        tier,
        leaf,
        trees,
        (v, k) => ({
          sx: v.h * (0.22 * (1 - f) + 0.045) * (1 + 0.12 * Math.sin(k * 2.7)),
          sy: v.h * (0.4 - 0.17 * f),
          sz: v.h * (0.2 * (1 - f) + 0.045) * (1 + 0.1 * Math.cos(k * 5.2)),
          dy: v.h * (0.17 + 0.115 * i),
          rot: i * 1.21
        }),
        'Authored irregular 3D conifer foliage'
      )
    );
  }
  const cheapOriginal = cheap.map((m) => m.instanceMatrix.array.slice());
  const model = buildNearTreeGeometry(THREE, 'pine', 0),
    nearTrunk = new THREE.InstancedMesh(model.trunk, trunk, 16),
    nearCrown = new THREE.InstancedMesh(model.crown, leaf, 16);
  nearTrunk.name = 'Existing engine volumetric source-class pine trunks';
  nearCrown.name = 'Existing engine volumetric source-class pine crowns';
  nearTrunk.count = nearCrown.count = 0;
  nearTrunk.frustumCulled = nearCrown.frustumCulled = false;
  scene.add(nearTrunk, nearCrown);
  let picked = [];
  function updateNearTrees(x, z) {
    for (const i of picked)
      for (let k = 0; k < cheap.length; k++) cheap[k].setMatrixAt(i, tmp.fromArray(cheapOriginal[k], i * 16));
    picked = trees
      .map((v, i) => ({ i, dist: Math.hypot(v.x - x, v.z - z) }))
      .filter((q) => q.dist < 160)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 16)
      .map((q) => q.i);
    for (const [j, i] of picked.entries()) {
      const v = trees[i],
        scale = v.h / model.height;
      P.set(v.x, v.y, v.z);
      Q.setFromAxisAngle(up, v.rot);
      S.set(scale, scale, scale);
      tmp.compose(P, Q, S);
      nearTrunk.setMatrixAt(j, tmp);
      nearCrown.setMatrixAt(j, tmp);
      S.set(0, 0, 0);
      tmp.compose(P, Q, S);
      for (const m of cheap) m.setMatrixAt(i, tmp);
    }
    nearTrunk.count = nearCrown.count = picked.length;
    nearTrunk.instanceMatrix.needsUpdate = nearCrown.instanceMatrix.needsUpdate = true;
    for (const m of cheap) m.instanceMatrix.needsUpdate = true;
  }
  const shrub = new THREE.IcosahedronGeometry(1, 1).translate(0, 0.45, 0),
    sm = new THREE.MeshStandardMaterial({ color: 0x617349, roughness: 1 });
  for (let j = 0; j < 3; j++)
    inst(
      shrub,
      sm,
      dwarf,
      (v) => ({
        sx: v.h * 0.9,
        sy: v.h * 0.65,
        sz: v.h * 0.83,
        dx: Math.cos(v.rot + j * 2.094) * v.h * 0.38,
        dz: Math.sin(v.rot + j * 2.094) * v.h * 0.38
      }),
      'Authored dwarf-pine source polygons'
    );
  inst(
    new THREE.IcosahedronGeometry(1, 0).translate(0, 0.25, 0),
    new THREE.MeshStandardMaterial({ color: 0xbcb8af, roughness: 1 }),
    rock,
    (v) => ({ sx: v.h * 0.8, sy: v.h * 0.7, sz: v.h * 0.64 }),
    'Authored scree/rock source regions'
  );
  scene.updateMatrixWorld(true);
  const probes = [];
  for (let i = 0; i < instances.length; i += Math.max(1, Math.floor(instances.length / 30))) {
    const v = instances[i],
      hits = new THREE.Raycaster(
        new THREE.Vector3(v.x, v.y + 10, v.z),
        new THREE.Vector3(0, -1, 0)
      ).intersectObjects(ground, false);
    probes.push(hits.length ? Math.abs(hits[0].point.y - v.y) : null);
  }
  if (probes.some((x) => x === null || x > 0.002)) throw Error('Native vegetation ground contact mismatch');
  let reverse = direction === 'reverse',
    near = false;
  const pts = d.cameraGroundContext;
  const mini = el('canvas');
  mini.width = 210;
  mini.height = 150;
  mini.setAttribute('aria-label', 'Werkelijke bronroute op kaart, 2D');
  mini.style.cssText =
    'position:absolute;right:8px;top:8px;width:min(34%,180px);height:auto;opacity:.94;border:1px solid #fff9;border-radius:6px;pointer-events:none';
  stage.append(mini);
  const mc = mini.getContext('2d'),
    xs = pts.map((q) => q[1]),
    zs = pts.map((q) => q[3]),
    minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs),
    scale = Math.min((mini.width - 22) / Math.max(1, maxX - minX), (mini.height - 35) / Math.max(1, maxZ - minZ)),
    px = (x) => 11 + (x - minX) * scale + (mini.width - 22 - (maxX - minX) * scale) / 2,
    pz = (z) => 18 + (z - minZ) * scale + (mini.height - 35 - (maxZ - minZ) * scale) / 2;
  function drawMini(q) {
    mc.fillStyle = '#192e37';
    mc.fillRect(0, 0, mini.width, mini.height);
    mc.strokeStyle = '#75c9f8';
    mc.lineWidth = 2;
    mc.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i) mc.lineTo(px(p[1]), pz(p[3]));
      else mc.moveTo(px(p[1]), pz(p[3]));
    }
    mc.stroke();
    mc.fillStyle = '#fff';
    mc.beginPath();
    mc.arc(px(q[1]), pz(q[3]), 4, 0, Math.PI * 2);
    mc.fill();
    mc.font = '11px sans-serif';
    mc.fillText('Bronroute 2D · geen wegdek', 8, 12);
    mc.fillText((q[0] / 1000).toFixed(2) + ' km bronstation', 8, mini.height - 5);
  }
  function view(i) {
    const { p, eye, target } = landscapeView(pts, i, reverse, near);
    camera.position.set(...eye);
    camera.lookAt(...target);
    updateNearTrees(camera.position.x, camera.position.z);
    renderer.render(scene, camera);
    drawMini(p);
    root.dataset.sourceStationM = String(p[0]);
    root.dataset.nearEngineTrees = String(picked.length);
    return {
      station: p[0],
      direction: reverse ? 'reverse' : 'forward',
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      nearEngineTrees: picked.length
    };
  }
  const stats = {
    terrainVertices: totalV,
    terrainTriangles: totalT,
    farContextTriangles: farTriangles,
    sourceBoundaryDifferenceMPercentiles: farMeta.sourceBoundaryVerticalDifferenceMPercentiles,
    buildingCount: d.buildingCount,
    wallTriangles: wallCount,
    roofTriangles: roofCount,
    vegetationCount: instances.length,
    groundProbeCount: probes.length,
    maximumGroundContactDeltaM: Math.max(...probes),
    roadMeshCount: 0,
    roadPhysicsEnabled: false,
    sourceRoadZ: null
  };
  root.dataset.sourceLandscape = JSON.stringify(stats);
  root.dataset.noCoherentRoadSurface = 'true';
  const toggle = el('button', 'Lage bronblik (geen rit)');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', 'false');
  let current = 0;
  toggle.onclick = () => {
    near = !near;
    toggle.setAttribute('aria-pressed', String(near));
    toggle.textContent = near ? 'Hoge bronblik' : 'Lage bronblik (geen rit)';
    view(current);
  };
  controls.append(toggle);
  root.append(
    el(
      'small',
      'BZ 2,5 m gemeten grond en bronbeelden 2023; apart TINITALY 10–80 m horizon, werkelijk hoogteverschil tussen bronnen niet gelijkgemaakt. De foto op de grond is geen gemeten wegdek. Gebouwen en bomen zijn representatieve 3D op echte voetafdruk/landcover. Geen aaneengesloten rit, geen trainer- of weghoogte.'
    )
  );
  return {
    extent: pts.length - 1,
    triCount: totalT + farTriangles,
    renderPose: (step) => {
      current = step;
      return view(step);
    }
  };
}
