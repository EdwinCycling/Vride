export const CLIMB_BEHIND = 25;
export const CLIMB_AHEAD = 100;
// One distinct colour per percentage point, with a shared green at zero.
const gradeStops = [
  [-15, 0x10195f], [-10, 0x1644ae], [-5, 0x168dd1],
  [0, 0x4bd36b], [3, 0xf2d42c], [6, 0xf68224], [9, 0xe43442],
  [12, 0xa52088], [15, 0x48066d]
];
const unknownGrade = { key: 'unknown', color: '#CFD8E2' };
export function climbGradeBand(grade) {
  if (!Number.isFinite(grade)) return unknownGrade;
  const value = Math.max(-15, Math.min(15, Math.round(grade)));
  const hi = gradeStops.findIndex(([stop]) => stop >= value);
  const [b, bc] = gradeStops[hi], [a, ac] = gradeStops[Math.max(0, hi - 1)];
  const t = b === a ? 0 : (value - a) / (b - a);
  const channel = shift => Math.round(((ac >> shift) & 255) * (1 - t) + ((bc >> shift) & 255) * t);
  const color = '#' + [16,8,0].map(s => channel(s).toString(16).padStart(2,'0')).join('');
  return { key: value === 0 ? 'green' : 'grade-' + value, color };
}

export function climbForecastEnd(state) {
  if (!state) return Infinity;
  if (Number.isFinite(state.routeDistanceMeters)) return state.routeDistanceMeters;
  // A free ride with a pending turn has no committed route after the junction.
  if (state.junction?.choices?.length && !state.junction.chosenBranch) {
    return state.progressMeters - state.segmentProgressMeters + state.segmentLengthMeters;
  }
  return Infinity;
}

export function routePolylineElevation(points, length, distance, loop) {
  if (!(length > 0) || points.length < 2) return null;
  const ratio = loop ? ((distance % length) + length) % length / length
    : Math.max(0, Math.min(1, distance / length));
  const index = ratio * (loop ? points.length : points.length - 1);
  const a = points[Math.floor(index)]?.y;
  const b = points[loop ? (Math.floor(index) + 1) % points.length : Math.min(points.length - 1, Math.floor(index) + 1)]?.y;
  return Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * (index % 1) : null;
}

export function makeClimbDetail({ progress, elevationAt, start = 0, end = Infinity }) {
  if (!Number.isFinite(progress) || progress < start || progress > end + 1e-6) return null;
  const origin = elevationAt(progress);
  if (!Number.isFinite(origin)) return null;
  const lo = Math.max(-CLIMB_BEHIND, start - progress);
  const hi = Math.min(CLIMB_AHEAD, Math.max(0, end - progress));
  // Anchor the colored bands to road distance so they slide rather than flip.
  const grid = 5, epsilon = 1e-6;
  const offsets = [lo];
  for (let station = Math.floor((progress + lo) / grid) * grid + grid; station < progress + hi - epsilon; station += grid) {
    const offset = station - progress;
    if (offset > lo + epsilon) offsets.push(offset);
  }
  if (lo < -epsilon && hi > epsilon && !offsets.some(d => Math.abs(d) < epsilon)) offsets.push(0);
  if (hi > lo + epsilon) offsets.push(hi);
  offsets.sort((a,b) => a-b);
  const points = offsets.map(offset => {
    const distance = Math.min(end, Math.max(start, progress + offset));
    const y = offset === 0 ? origin : elevationAt(distance);
    return { offset, delta: Number.isFinite(y) ? y - origin : null };
  });
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i];
    if (from.delta === null || to.delta === null) continue;
    const midpoint = progress + (from.offset + to.offset) / 2;
    const station = Math.floor(midpoint / grid) * grid + grid / 2;
    const left = Math.max(start, station - 10), right = Math.min(end, station + 10);
    const a = elevationAt(left), b = elevationAt(right);
    const grade = Number.isFinite(a) && Number.isFinite(b) && right > left
      ? Math.round(1e6 * 100 * (b - a) / (right - left)) / 1e6 : 100 * (to.delta - from.delta) / (to.offset - from.offset);
    segments.push({from, to, grade});
  }
  const last = points.at(-1);
  const gradeAhead = hi > 0 && last.delta !== null && points.every(p=>p.offset<0 || p.delta!==null) ? 100 * last.delta / hi : null;
  // The number describes the road under the rider. The 100 m forecast is
  // useful independently and must not be presented as the current gradient.
  const left = Math.max(start, progress - 5), right = Math.min(end, progress + 5);
  const a = elevationAt(left), b = elevationAt(right);
  const currentGrade = right > left && Number.isFinite(a) && Number.isFinite(b)
    ? 100 * (b - a) / (right - left) : null;
  return { points, segments, gradeAhead, currentGrade, ahead: hi };
}

// Fit the vertical axis to the next 100 m, keeping zero at the centre.
// Rounded bounds and a small minimum avoid magnifying near-flat noise.
export function climbDetailScale(profile) {
  const peak = Math.max(0, ...(profile?.points ?? [])
    .filter(p => p.offset >= 0 && Number.isFinite(p.delta)).map(p => Math.abs(p.delta)));
  const needed = Math.max(.25, peak * 1.15);
  const power = 10 ** Math.floor(Math.log10(needed));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * power >= needed) ?? 10) * power;
}

export function climbDetailY(elevation, height, scale = 15) {
  const visible = Math.max(-scale, Math.min(scale, elevation));
  return 5 + (scale - visible) / (2 * scale) * Math.max(2, height - 13);
}

export function paintClimbDetail(canvas, profile, fallback = '') {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const wpx = Math.max(1, Math.round(w * ratio)), hpx = Math.max(1, Math.round(h * ratio));
  if (canvas.width !== wpx) canvas.width = wpx;
  if (canvas.height !== hpx) canvas.height = hpx;
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(wpx/w, 0, 0, hpx/h, 0, 0); ctx.clearRect(0,0,w,h);
  const x = d => 4 + (d + CLIMB_BEHIND) / (CLIMB_BEHIND + CLIMB_AHEAD) * (w - 8);
  const current = x(0);
  ctx.fillStyle = '#08131f'; ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#162437'; ctx.fillRect(0,0,current,h);
  if (!profile) {
    ctx.fillStyle='#d5e0ec'; ctx.font='9px system-ui'; ctx.textAlign='center';
    ctx.fillText(fallback,w/2,h/2+3,w-6); return;
  }
  const scale = climbDetailScale(profile);
  const y = elevation => climbDetailY(elevation, h, scale);
  ctx.strokeStyle='#435369'; ctx.lineWidth=1;
  for (const tick of [0,25,50,75]) {
    ctx.beginPath(); ctx.moveTo(x(tick),1); ctx.lineTo(x(tick),h-1); ctx.stroke();
  }
  ctx.globalAlpha=.48;
  for (const metres of [-scale * 2/3,-scale / 3,scale / 3,scale * 2/3]) {
    ctx.beginPath();ctx.moveTo(0,y(metres));ctx.lineTo(w,y(metres));ctx.stroke();
  }
  ctx.globalAlpha=1;
  ctx.beginPath();ctx.moveTo(0,y(0));ctx.lineTo(w,y(0));ctx.stroke();
  for (const {from,to,grade} of profile.segments) {
    const a=x(from.offset),b=x(to.offset),u=y(from.delta),v=y(to.delta);
    const color=climbGradeBand(grade).color;
    ctx.beginPath();ctx.moveTo(a,u);ctx.lineTo(b,v);ctx.lineTo(b,h-5);ctx.lineTo(a,h-5);ctx.closePath();
    ctx.fillStyle=color;ctx.globalAlpha=to.offset<=0?.17:.32;ctx.fill();
    ctx.globalAlpha=to.offset<=0?.65:1;
    ctx.beginPath();ctx.moveTo(a,u);ctx.lineTo(b,v);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=color;ctx.fillRect(a,h-4,b-a+.35,4);
  }
  ctx.globalAlpha=1;
  ctx.beginPath();ctx.moveTo(current,0);ctx.lineTo(current,h);ctx.strokeStyle='#f6fbff';ctx.lineWidth=1.5;ctx.stroke();
  ctx.beginPath();ctx.arc(current,y(0),3,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();
}
