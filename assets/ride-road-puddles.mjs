const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (v, length) => ((v % length) + length) % length;

export function stepRoadWetness(wetness, rain, dt) {
  const t = clamp(Number(dt) || 0, 0, 1);
  const heavy = clamp(((Number(rain) || 0) - .55) / .45, 0, 1);
  return clamp(wetness + t * (heavy / 95 - (heavy > 0 ? 0 : 1 / 480)), 0, 1);
}

function hash(n) {
  let x = Math.imul(n ^ 0x45d9f3b, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const CELL = 18, ACROSS = 4, ALONG = 8, CAPACITY = 28;
const VERTICES = (ACROSS + 1) * (ALONG + 1);

// Each patch is a small, road-conforming mesh. Its outline and wetness
// threshold are fixed in route space, even as the rider crosses a cell.
export function createRoadPuddles(T, scene) {
  const geometry = new T.BufferGeometry();
  const positions = new Float32Array(CAPACITY * VERTICES * 3);
  const normals = new Float32Array(positions.length);
  const uvs = new Float32Array(CAPACITY * VERTICES * 2);
  const details = new Float32Array(uvs.length);
  const indices = [];
  for (let patch = 0; patch < CAPACITY; patch++) {
    const base = patch * VERTICES;
    for (let row = 0; row <= ALONG; row++) {
      for (let col = 0; col <= ACROSS; col++) {
        const i = base + row * (ACROSS + 1) + col;
        uvs[i * 2] = col / ACROSS;
        uvs[i * 2 + 1] = row / ALONG;
        if (row < ALONG && col < ACROSS) {
          const next = i + ACROSS + 1;
          indices.push(i, next, i + 1, i + 1, next, next + 1);
        }
      }
    }
  }
  const position = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
  const normal = new T.BufferAttribute(normals, 3).setUsage(T.DynamicDrawUsage);
  const detail = new T.BufferAttribute(details, 2).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(indices);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geometry.setAttribute('aPuddle', detail);
  geometry.setDrawRange(0, 0);

  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    extensions: {derivatives: true},
    uniforms: {
      uWet: {value: 0},
      uSky: {value: new T.Color(.35, .40, .43)},
      uFogDensity: {value: 0}
    },
    vertexShader: `
      attribute vec2 aPuddle;
      varying vec2 vUv, vPuddle;
      varying vec3 vWorld, vNormal;
      void main() {
        vUv = uv;
        vPuddle = aPuddle;
        vWorld = position;
        vNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uWet, uFogDensity;
      uniform vec3 uSky;
      varying vec2 vUv, vPuddle;
      varying vec3 vWorld, vNormal;
      float softMin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }
      void main() {
        // Two unequal, gently curved lobes make an irregular shore.
        // The contour stays fixed in world space as the camera moves.
        float seed = vPuddle.x;
        float a = fract(seed * 13.37), b = fract(seed * 31.71), c = fract(seed * 57.17);
        vec2 bounds = vUv * 2.0 - 1.0;
        vec2 p = bounds;
        p.x *= mix(-1.0, 1.0, step(0.5, seed));
        p.x += mix(0.045, 0.14, a) * sin(p.y * 3.1 + seed * 6.28);
        vec2 center = vec2(mix(-0.15, -0.06, b), mix(-0.07, 0.06, c));
        float mainLobe = length((p - center) / vec2(mix(0.60, 0.72, a), mix(0.69, 0.81, b)));
        vec2 lobeCenter = vec2(mix(0.20, 0.33, a), mix(-0.34, 0.34, b));
        float sideLobe = length((p - lobeCenter) / vec2(mix(0.30, 0.48, c), mix(0.30, 0.55, a)));
        float edge = softMin(mainLobe, sideLobe, 0.22);
        edge += 0.025 * sin(p.x * 9.0 + p.y * 4.0 + seed * 17.0)
                      * sin(p.y * 7.0 - seed * 11.0);
        float aa = clamp(fwidth(edge) * 1.25, 0.055, 0.22);
        float shore = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, edge))
                    * (1.0 - smoothstep(0.88, 1.0, max(abs(bounds.x), abs(bounds.y))));
        float footprint = max(fwidth(vUv.x), fwidth(vUv.y));
        float pixelFade = 1.0 - smoothstep(0.16, 0.65, footprint);
        float wet = smoothstep(vPuddle.y, vPuddle.y + 0.24, uWet);
        float dist = length(cameraPosition - vWorld);
        float distanceFade = 1.0 - smoothstep(48.0, 80.0, dist);
        float fogFade = exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vNormal);
        float facing = clamp(dot(view, n), 0.0, 1.0);
        float fresnel = 0.025 + 0.975 * pow(1.0 - facing, 5.0);
        vec3 reflected = reflect(-view, n);
        float cloud = sin(reflected.x * 4.0 + reflected.z * 2.7 + vWorld.x * 0.018)
                    * sin(reflected.z * 3.3 - vWorld.z * 0.018);
        vec3 sky = uSky * mix(1.05, 0.76, smoothstep(0.0, 0.85, reflected.y)) * (0.97 + 0.03 * cloud);
        vec3 water = mix(vec3(0.055, 0.065, 0.068), sky, 0.22 + 0.68 * fresnel);
        water *= 1.0 - 0.16 * smoothstep(0.74, 1.05, edge);
        float alpha = shore * wet * distanceFade * pixelFade * fogFade * (0.18 + 0.48 * fresnel);
        gl_FragColor = vec4(water, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Rain puddles';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);

  let wet = 0, lastCell = Infinity, lastLoopLength = 0, lastLength = 0;
  let lastSample = null, lastProbeTime = -Infinity, probes = [], patchCache = new Map();

  function sampleAt(sample, s, lane, loopLength) {
    const p = sample(loopLength ? wrap(s, loopLength) : s, lane, {});
    if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) return null;
    if (Number.isFinite(p.lane) && Math.abs(p.lane - lane) > .035) return null;
    return p;
  }

  function snapshot(p) {
    return p ? {xyz: [p.x, p.y, p.z], kind: p.kind, id: p.id, room: p.laneAvailable} : null;
  }

  function probeAt(sample, s, loopLength, length) {
    if (!loopLength && length && s > length) return null;
    return snapshot(sampleAt(sample, s, 0, loopLength));
  }

  function sameProbe(a, b) {
    if (a === null || b === null) return a === b;
    return a.kind === b.kind && a.id === b.id && Object.is(a.room, b.room)
      && Math.hypot(...a.xyz.map((v, i) => v - b.xyz[i])) < .05;
  }

  function addPatch(index, sample, s, lane, width, length, seed, birth, loopLength, routeLength) {
    if (!loopLength && (s - length < 0 || (routeLength && s + length > routeLength))) return false;
    const points = [];
    for (let row = 0; row <= ALONG; row++) {
      for (let col = 0; col <= ACROSS; col++) {
        const ds = (2 * row / ALONG - 1) * length;
        const dl = (2 * col / ACROSS - 1) * width;
        const p = sampleAt(sample, s + ds, lane + dl, loopLength);
        if (!p) return false;
        const i = row * (ACROSS + 1) + col;
        const tooFar = (q, limit) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]) > limit;
        if (col && tooFar(points[i - 1], width * 2 / ACROSS * 2.5 + .2)) return false;
        if (row && tooFar(points[i - ACROSS - 1], length * 2 / ALONG * 2.5 + .25)) return false;
        points.push([p.x, p.y, p.z]);
      }
    }
    const base = index * VERTICES;
    for (let row = 0; row <= ALONG; row++) {
      for (let col = 0; col <= ACROSS; col++) {
        const i = row * (ACROSS + 1) + col;
        const target = base + i, p = points[i];
        positions.set([p[0], p[1] + .012, p[2]], target * 3);
        details.set([seed, birth], target * 2);
        const left = points[row * (ACROSS + 1) + Math.max(0, col - 1)];
        const right = points[row * (ACROSS + 1) + Math.min(ACROSS, col + 1)];
        const back = points[Math.max(0, row - 1) * (ACROSS + 1) + col];
        const front = points[Math.min(ALONG, row + 1) * (ACROSS + 1) + col];
        const ax = right[0] - left[0], ay = right[1] - left[1], az = right[2] - left[2];
        const bx = front[0] - back[0], by = front[1] - back[1], bz = front[2] - back[2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const scale = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
        nx *= scale; ny *= scale; nz *= scale;
        normals.set([nx, ny || (nx === 0 && nz === 0 ? 1 : 0), nz], target * 3);
      }
    }
    return true;
  }

  function update(dt, time, rain, station, sample, options = {}) {
    wet = stepRoadWetness(wet, rain, dt);
    material.uniforms.uWet.value = wet;
    if (scene.fog?.color) material.uniforms.uSky.value.copy(scene.fog.color);
    material.uniforms.uFogDensity.value = scene.fog?.density ?? 0;
    if (wet <= 0 || !Number.isFinite(station) || typeof sample !== 'function') {
      mesh.visible = false;
      lastCell = Infinity;
      patchCache.clear();
      return;
    }
    mesh.visible = true;
    const loopLength = Number.isFinite(options.loopLength) && options.loopLength > 0 ? options.loopLength : 0;
    const routeLength = Number.isFinite(options.length) && options.length > 0 ? options.length : 0;
    const loopCells = loopLength ? Math.ceil(loopLength / CELL) : 0;
    const span = loopCells ? loopLength / loopCells : CELL;
    const cell = Math.floor(station / span);
    const sameRoute = loopLength === lastLoopLength && routeLength === lastLength && sample === lastSample;
    if (cell === lastCell && sameRoute) {
      if (Number.isFinite(time) && time >= lastProbeTime && time - lastProbeTime < 1) return;
    }
    const unchanged = sameRoute && probes.every(p => sameProbe(p.state, probeAt(sample, p.s, loopLength, routeLength)));
    if (cell === lastCell && unchanged) {
      lastProbeTime = Number.isFinite(time) ? time : 0;
      return;
    }
    if (!unchanged) patchCache.clear();
    lastCell = cell; lastLoopLength = loopLength; lastLength = routeLength; lastSample = sample;
    lastProbeTime = Number.isFinite(time) ? time : 0;
    probes = [];

    let count = 0;
    const nextCache = new Map();
    const seen = new Set();
    for (let k = cell - 6; k <= cell + 7 && count < CAPACITY; k++) {
      if (!loopCells && k < 0) continue;
      const key = loopCells ? wrap(k, loopCells) : k;
      if (seen.has(key)) continue;
      seen.add(key);
      const two = hash(key * 73 + 5) < .16;
      if (hash(key * 73 + 7) < .23) continue;
      for (let slot = 0; slot < (two ? 2 : 1) && count < CAPACITY; slot++) {
        const id = key * 73 + slot * 997;
        const fraction = two
          ? (slot ? .69 + .13 * hash(id + 17) : .18 + .24 * hash(id + 17))
          : .22 + .50 * hash(id + 17);
        const rawS = (k + fraction) * span;
        const s = loopLength ? wrap(rawS, loopLength) : rawS;
        if (!loopLength && routeLength && s > routeLength) continue;
        const center = sampleAt(sample, s, 0, loopLength);
        probes.push({s, state: snapshot(center)});
        if (!center || ['sand', 'trail'].includes(center.kind)) continue;
        const room = Number.isFinite(center.laneAvailable) ? Math.max(0, center.laneAvailable - .08) : 2;
        const side = hash(id + 43) < .5 ? -1 : 1;
        const lane = side * room * (hash(id + 47) < .16 ? .08 : .35 + .43 * hash(id + 51));
        const width = Math.min(.38 + .68 * hash(id + 23), (room - Math.abs(lane)) * .88);
        if (width < .16) continue;
        const length = .85 + 1.35 * hash(id + 29);
        if (!loopLength && (s - length < 0 || (routeLength && s + length > routeLength))) continue;
        for (const end of [s - length, s + length]) {
          probes.push({s: end, state: probeAt(sample, end, loopLength, routeLength)});
        }
        const seed = hash(id + 61), birth = .015 + .42 * hash(id + 67);
        const cacheKey = key + ':' + slot;
        const base = count * VERTICES;
        let cached = patchCache.get(cacheKey);
        if (cached === undefined) {
          if (addPatch(count, sample, s, lane, width, length, seed, birth, loopLength, routeLength)) {
            cached = {
              positions: positions.slice(base * 3, (base + VERTICES) * 3),
              normals: normals.slice(base * 3, (base + VERTICES) * 3),
              details: details.slice(base * 2, (base + VERTICES) * 2)
            };
          } else cached = null;
        } else if (cached) {
          positions.set(cached.positions, base * 3);
          normals.set(cached.normals, base * 3);
          details.set(cached.details, base * 2);
        }
        nextCache.set(cacheKey, cached);
        if (cached) count++;
      }
    }
    patchCache = nextCache;
    geometry.setDrawRange(0, count * ACROSS * ALONG * 6);
    position.needsUpdate = normal.needsUpdate = detail.needsUpdate = true;
  }
  return {update, dispose() { scene.remove(mesh); geometry.dispose(); material.dispose(); }};
}
