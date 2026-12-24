// Local, approximate attribution of 0.05° explorer tiles to countries.
// Natural Earth boundaries are generalized. Tiles near a coastline or border
// remain unassigned. No ride coordinates are sent to a service.
const BORDER_KM = 6;
const BIN_DEGREES = 5;
const LON_BINS = 360 / BIN_DEGREES;
const mod = (x, n) => ((x % n) + n) % n;
const nearLongitude = (x, reference) => x + 360 * Math.round((reference - x) / 360);

function prepareRing(points, reference = null) {
  if (!Array.isArray(points) || points.length < 4) throw Error('Invalid country boundary');
  let previous = reference ?? points[0][0];
  const ring = points.map(([longitude, latitude]) => {
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(latitude) > 90) throw Error('Invalid boundary coordinate');
    const x = nearLongitude(longitude, previous);
    previous = x;
    return [x, latitude];
  });
  return ring;
}

function bounds(ring) {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [x, y] of ring) {
    west = Math.min(west, x); east = Math.max(east, x);
    south = Math.min(south, y); north = Math.max(north, y);
  }
  return {west, east, south, north};
}

function insideRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function nearRing(x, y, ring) {
  // Local equirectangular distance is sufficient for the small exclusion band.
  const lonScale = 111.195 * Math.cos(y * Math.PI / 180), latScale = 111.195;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = (ring[j][0] - x) * lonScale, ay = (ring[j][1] - y) * latScale;
    const bx = (ring[i][0] - x) * lonScale, by = (ring[i][1] - y) * latScale;
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
    if ((ax + t * dx) ** 2 + (ay + t * dy) ** 2 <= BORDER_KM ** 2) return true;
  }
  return false;
}

/** Approximate country at a WGS84 point. Borders, coasts, overlaps and
 * unclassified areas remain unknown. The function does not retain coordinates. */
export function createCountryBoundaryLookup(countries) {
  if (!Array.isArray(countries) || !countries.length) throw Error('Invalid country dataset');
  const bins = new Map();
  for (const [code, polygons] of countries) {
    if ((code !== null && !/^[A-Z]{2}$/.test(code)) || !Array.isArray(polygons)) throw Error('Invalid country');
    for (const polygon of polygons) {
      const outer = prepareRing(polygon[0]), box = bounds(outer);
      const center = (box.west + box.east) / 2;
      const rings = [outer, ...polygon.slice(1).map(ring => prepareRing(ring, center))];
      const shape = {code, box, center, rings};
      const latPad = BORDER_KM / 110;
      const edgeLat = Math.min(89, Math.max(Math.abs(box.south), Math.abs(box.north)) + latPad);
      const lonPad = Math.min(180, BORDER_KM / (110 * Math.cos(edgeLat * Math.PI / 180)));
      const south = Math.max(0, Math.floor((box.south - latPad + 90) / BIN_DEGREES));
      const north = Math.min(180 / BIN_DEGREES - 1, Math.floor((box.north + latPad + 90) / BIN_DEGREES));
      const west = Math.floor((box.west - lonPad + 180) / BIN_DEGREES);
      const east = Math.floor((box.east + lonPad + 180) / BIN_DEGREES);
      for (let a = south; a <= north; a++) {
        const used = new Set();
        for (let b = west; b <= east && b < west + LON_BINS; b++) {
          const key = a * LON_BINS + mod(b, LON_BINS);
          if (used.has(key)) continue;
          used.add(key);
          if (!bins.has(key)) bins.set(key, []);
          bins.get(key).push(shape);
        }
      }
    }
  }
  return (lat, lon) => {
    if (!Number.isFinite(lat) || Math.abs(lat) > 85 || !Number.isFinite(lon) || Math.abs(lon) > 180) return null;
    const key = Math.floor((lat + 90) / BIN_DEGREES) * LON_BINS + mod(Math.floor((lon + 180) / BIN_DEGREES), LON_BINS);
    const found = new Set();
    let uncertain = false;
    for (const shape of bins.get(key) ?? []) {
      const x = nearLongitude(lon, shape.center), {box, rings} = shape;
      if (x < box.west || x > box.east || lat < box.south || lat > box.north) continue;
      if (!insideRing(x, lat, rings[0]) || rings.slice(1).some(ring => insideRing(x, lat, ring))) continue;
      if (!shape.code || rings.some(ring => nearRing(x, lat, ring))) uncertain = true;
      found.add(shape.code);
    }
    return !uncertain && found.size === 1 ? [...found][0] : null;
  };
}

/** Cache only coarse explorer tile IDs, never original GPS coordinates. */
export function createIndianaCountryLookup(countries) {
  const atPoint=createCountryBoundaryLookup(countries),cache=new Map();
  return tile=>{
    if(cache.has(tile))return cache.get(tile);
    const match=typeof tile==='string'&&/^T:(0|-?[1-9]\d{0,3}):(0|-?[1-9]\d{0,3})$/.exec(tile);
    if(!match)return null;
    const row=Number(match[1]),col=Number(match[2]);
    if(row < -1702 || row > 1701 || col < -3600 || col >= 3600)return null;
    const result=atPoint((row+.5)/20,(col+.5)/20);cache.set(tile,result);return result;
  };
}

let pending;
export function loadIndianaCountryLookup() {
  if (!pending) pending = fetch(new URL('./geo-public/ne-countries-50m-v1.json', import.meta.url))
    .then(response => { if (!response.ok) throw Error('Country boundaries unavailable'); return response.json(); })
    .then(data => createIndianaCountryLookup(data.countries))
    .catch(error => { pending = null; throw error; });
  return pending;
}
