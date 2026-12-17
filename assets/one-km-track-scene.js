import { createOvalFinishGantry } from './oval-finish-gantry.js';

export const TRACK_LANE_COUNT = 7;
export const TRACK_LANE_WIDTH_METERS = 1.4;
export const TRACK_SURFACE_WIDTH_METERS = TRACK_LANE_COUNT * TRACK_LANE_WIDTH_METERS;

function laneMarking(THREE, curve, offset, { segments = 1000, width = 0.045, lift = 0.035 } = {}) {
  const positions = new Float32Array((segments + 1) * 6);
  const indices = new Uint32Array(segments * 6);
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();

  for (let index = 0; index <= segments; index++) {
    const u = index / segments;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    side.set(-tangent.z, 0, tangent.x).normalize();
    edgeA.copy(point).addScaledVector(side, offset - width / 2);
    edgeB.copy(point).addScaledVector(side, offset + width / 2);
    positions.set([edgeA.x, edgeA.y + lift, edgeA.z, edgeB.x, edgeB.y + lift, edgeB.z], index * 6);
    if (index < segments) {
      const vertex = index * 2;
      indices.set([vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2], index * 6);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function createRubberTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#9b4439';
  context.fillRect(0, 0, canvas.width, canvas.height);

  let seed = 91371;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let index = 0; index < 1700; index++) {
    const light = random() > 0.5;
    const alpha = 0.04 + random() * 0.12;
    context.fillStyle = light ? `rgba(255,211,180,${alpha})` : `rgba(30,12,12,${alpha})`;
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    context.fillRect(x, y, 1 + random() * 3, 1 + random() * 7);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Create low-cost lane markings for the flat 1 km stadium oval. */
export function createOneKmTrackVisuals(THREE, curve) {
  const group = new THREE.Group();
  group.name = '1 km athletics-style track markings';
  const paint = new THREE.MeshStandardMaterial({ color: 0xf1dfc5, roughness: 0.82, metalness: 0 });
  const halfWidth = TRACK_SURFACE_WIDTH_METERS / 2;
  const offsets = Array.from({ length: TRACK_LANE_COUNT - 1 }, (_, index) =>
    -halfWidth + (index + 1) * TRACK_LANE_WIDTH_METERS);
  offsets.push(-halfWidth + 0.04, halfWidth - 0.04);

  for (const offset of offsets) {
    const line = new THREE.Mesh(laneMarking(THREE, curve, offset), paint);
    line.receiveShadow = true;
    line.renderOrder = 2;
    group.add(line);
  }

  // The finish line spans the full track and crosses the centerline at distance zero.
  const start = curve.getPointAt(0);
  const tangent = curve.getTangentAt(0);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const finish = new THREE.BufferGeometry();
  const a = start.clone().addScaledVector(side, -halfWidth);
  const b = start.clone().addScaledVector(side, halfWidth);
  const c = a.clone().addScaledVector(tangent, 0.15);
  const d = b.clone().addScaledVector(tangent, 0.15);
  finish.setAttribute('position', new THREE.Float32BufferAttribute([
    a.x, a.y + 0.04, a.z, b.x, b.y + 0.04, b.z,
    c.x, c.y + 0.04, c.z, d.x, d.y + 0.04, d.z
  ], 3));
  finish.setIndex([0, 1, 2, 1, 3, 2]);
  finish.computeVertexNormals();
  const finishLine = new THREE.Mesh(finish, paint);
  finishLine.renderOrder = 2;
  group.add(finishLine);

  const gantry = createOvalFinishGantry(THREE, curve, {surfaceWidthMeters: TRACK_SURFACE_WIDTH_METERS});
  group.add(gantry.group);
  return { group, rubberTexture: createRubberTexture(THREE), setDetail: gantry.setDetail };
}
