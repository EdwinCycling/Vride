/** Shortcuts point to existing circuits so route URLs, GPX and ride rules stay identical. */
export const FEATURED_WORLD_ROUTES = Object.freeze([
  Object.freeze({ id: 'tuesday-group-ride-flanders', title: 'Vlaanderen', tag: 'Cobbles & hills', tone: 'flanders' }),
  Object.freeze({ id: 'pienza', title: 'Pienza', tag: 'Tuscan hills', tone: 'pienza', aliases: 'Pianenza Toscana Toscane' }),
  Object.freeze({ id: 'windy-ride', title: 'Wind route', tag: 'Headwind', tone: 'wind' }),
  Object.freeze({ id: 'pine-mtb', title: 'MTB', tag: 'Forest singletrack', tone: 'mtb' }),
]);
const ATLAS_WIDTH = 1500, ATLAS_HEIGHT = 760;
export const WORLD_ATLAS_OVERVIEW = Object.freeze([0, 0, ATLAS_WIDTH, ATLAS_HEIGHT]);
const clamp = (value, limit) => Math.max(0, Math.min(value, limit));

/** Padding keeps starts, selected track and the coast inside the visible route view. */
export function worldAtlasRouteView(graph, edgeIds) {
  const edges = new Set(edgeIds);
  const selected = graph.segments.filter(segment => edges.has(segment.id)).flatMap(segment => segment.mapPoints || []);
  if (!selected.length) return [...WORLD_ATLAS_OVERVIEW];
  const xs = selected.map(([x]) => x), ys = selected.map(([, y]) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const width = Math.min(ATLAS_WIDTH, Math.max((right - left) * 1.34, (bottom - top) * 2.64, 350));
  const height = width * ATLAS_HEIGHT / ATLAS_WIDTH;
  return [
    clamp((left + right - width) / 2, ATLAS_WIDTH - width),
    clamp((top + bottom - height) / 2, ATLAS_HEIGHT - height),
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
    clamp(y + (oldHeight - height) / 2, ATLAS_HEIGHT - height),
    width, height,
  ];
}
