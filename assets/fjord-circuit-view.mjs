// The standalone loop needs the Fjord and the roads visible at its entrance.
// Keep the full graph for navigation and physics, including on combined rides.
const FJORD_VIEW_ROADS = new Set([
  'fjord-frost', 'fjord-frost-access', 'greenfell-climb', 'greenfell-descent'
]);

export function createFjordCircuitView(worldRoute, params) {
  const active = Boolean(worldRoute && params.get('route') === 'fjord-frost' && !params.has('trial'));
  return { active, includesRoad: id => !active || FJORD_VIEW_ROADS.has(id) };
}
