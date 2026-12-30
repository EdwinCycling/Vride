const ROAD_KINDS = new Set(['coast', 'connector', 'wind', 'track', 'gpx-climb', 'gpx-descent', 'gpx-route', 'gpx-connector']);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function classifyWorldRouteSurface(compiled, graph) {
  const segments = new Map(graph.segments.map(segment => [segment.id, segment]));
  const surfaces = new Set(compiled.legs.map(leg => {
    const segment=segments.get(leg.edgeId),kind=segment?.kind;
    if (segment?.surfaceKind === 'limestone-gravel') return 'gravel';
    if (kind === 'trail' || segments.get(leg.edgeId)?.unpaved) return 'trail';
    if (kind === 'sand') return 'sand';
    return ROAD_KINDS.has(kind) ? 'road' : 'road';
  }));
  if (surfaces.size > 1) return 'mixed';
  return surfaces.values().next().value || 'road';
}

export function estimateWorldRouteDifficulty({ distanceMeters, ascentMeters, surface }) {
  const distanceKm = Math.max(0, distanceMeters / 1000);
  const climbPerKm = distanceKm > 0 ? ascentMeters / distanceKm : 0;
  const surfacePenalty = surface === 'trail' ? 1 : surface === 'sand' ? 1.1 : surface === 'gravel' ? .7 : surface === 'mixed' ? 0.65 : 0;
  const raw = 1 + climbPerKm / 11 + Math.max(0, distanceKm - 25) / 90 + surfacePenalty;
  return clamp(Math.round(raw * 2) / 2, 1, 5);
}

export function formatWorldRouteStars(rating) {
  const safeRating = clamp(Math.round(Number(rating) * 2) / 2, 1, 5);
  const whole = Math.floor(safeRating);
  return `${'★'.repeat(whole)}${safeRating % 1 ? '½' : ''}`;
}

export function summarizeWorldCircuit(compiled, graph) {
  const surface = classifyWorldRouteSurface(compiled, graph);
  const edgeCount = new Set(compiled.legs.map(leg => leg.edgeId)).size;
  return {
    ...compiled,
    distanceKm: compiled.distanceMeters / 1000,
    surface,
    edgeCount,
    legCount: compiled.legs.length,
    difficultyStars: estimateWorldRouteDifficulty({
      distanceMeters: compiled.distanceMeters,
      ascentMeters: compiled.ascentMeters,
      surface,
    }),
  };
}

const inRange = (value, filter, ranges) => {
  if (!filter || filter === 'all') return true;
  const [min, max] = ranges[filter] || [];
  return min != null && value >= min && value < max;
};

export function filterWorldRouteSummaries(routes, filters = {}) {
  const distanceRanges = { under25: [0, 25], km25to50: [25, 50], km50to75: [50, 75], km75to100: [75, 100], over100: [100, Infinity] };
  const ascentRanges = { under250: [0, 250], m250to500: [250, 500], m500to1000: [500, 1000], m1000to1500: [1000, 1500], over1500: [1500, Infinity] };
  const difficultyRanges = { stars1to2: [1, 2.5], stars25to35: [2.5, 4], stars4to45: [4, 5], stars5: [5, 5.5] };
  return routes.filter(route => {
    const isGrandTour = route.category === 'big';
    const matchesGroup = filters.group === 'grand-tours' ? isGrandTour : filters.group === 'other' ? !isGrandTour : true;
    const matchesDifficulty = !filters.difficulty || filters.difficulty === 'all'
      ? true
      : isGrandTour && inRange(route.difficultyStars, filters.difficulty, difficultyRanges);
    return matchesGroup
    && matchesDifficulty
    && inRange(route.distanceKm, filters.distance, distanceRanges)
    && inRange(route.ascentMeters, filters.ascent, ascentRanges)
    && (!filters.surface || filters.surface === 'all' || route.surface === filters.surface);
  });
}
