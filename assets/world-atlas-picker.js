/** Shortcuts point to existing circuits so route URLs, GPX and ride rules stay identical. */
export const FEATURED_WORLD_ROUTES = Object.freeze([
  Object.freeze({ id: 'tuesday-group-ride-flanders', title: 'Vlaanderen', tag: 'Cobbles & hills', tone: 'flanders' }),
  Object.freeze({ id: 'pienza', title: 'Pienza', tag: 'Tuscan hills', tone: 'pienza', aliases: 'Pianenza Toscana Toscane' }),
  Object.freeze({ id: 'windy-ride', title: 'Wind route', tag: 'Headwind', tone: 'wind' }),
  Object.freeze({ id: 'pine-mtb', title: 'MTB', tag: 'Forest singletrack', tone: 'mtb' }),
  Object.freeze({id:'alpine-valley',title:'Alpine Valley',tag:'Connected native loop',tone:'wind'}),
  Object.freeze({id:'leckhampton',title:'Leckhampton',tag:'Connected LiDAR / authored bypass',tone:'flanders'}),
]);
// Existing independent courses can be chosen from this atlas without presenting
// them as geometry segments of the connected Tidefold road network.
export const ATLAS_STANDALONE_COURSES = Object.freeze([
]);
export function atlasStandaloneCourse(id) {
  return ATLAS_STANDALONE_COURSES.find(course => course.id === id) || null;
}
export function atlasStandaloneSearch(id) {
  return atlasStandaloneCourse(id) ? `?course=${id}&via=atlas` : null;
}
export function readAtlasStandalone(search) {
  const params=new URLSearchParams(search);
  return params.get('via') === 'atlas' ? atlasStandaloneCourse(params.get('course')) : null;
}
const ATLAS_WIDTH = 1580, ATLAS_HEIGHT = 1130, ATLAS_TOP = -310;
export const WORLD_ATLAS_OVERVIEW = Object.freeze([0, ATLAS_TOP, ATLAS_WIDTH, ATLAS_HEIGHT]);
const clamp = (value, limit) => Math.max(0, Math.min(value, limit));
const clampY=(value,height)=>ATLAS_TOP+clamp(value-ATLAS_TOP,ATLAS_HEIGHT-height);

/** Padding keeps starts, selected track and the coast inside the visible route view. */
export function worldAtlasRouteView(graph, edgeIds) {
  const edges = new Set(edgeIds);
  const selected = graph.segments.filter(segment => edges.has(segment.id)).flatMap(segment => segment.mapPoints || []);
  if (!selected.length) return [...WORLD_ATLAS_OVERVIEW];
  const xs = selected.map(([x]) => x), ys = selected.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const width = Math.min(ATLAS_WIDTH, Math.max((right - left) * 1.34, (bottom - top) * 1.34 * ATLAS_WIDTH / ATLAS_HEIGHT, 350));
  const height = width * ATLAS_HEIGHT / ATLAS_WIDTH;
  return [
    clamp((left + right - width) / 2, ATLAS_WIDTH - width),
    clampY((top + bottom - height) / 2, height),
    width, height,
  ];
}

/** Keep zoom and keyboard/map controls within the bounds of the authored atlas. */
export function zoomWorldAtlas(view, factor) {
  if (!Number.isFinite(factor) || factor <= 0) return [...view];
  const [x, y, oldWidth, oldHeight] = view;
  const width = Math.max(280, Math.min(ATLAS_WIDTH, oldWidth * factor));
  const height = width * ATLAS_HEIGHT / ATLAS_WIDTH;
  return [
    clamp(x + (oldWidth - width) / 2, ATLAS_WIDTH - width),
    clampY(y + (oldHeight - height) / 2, height),
    width, height,
  ];
}

/** Translate the visible map frame without changing its zoom or crossing atlas bounds. */
export function panWorldAtlas(view, dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return [...view];
  const [x,y,width,height]=view;
  return [clamp(x+dx,ATLAS_WIDTH-width),clampY(y+dy,height),width,height];
}
