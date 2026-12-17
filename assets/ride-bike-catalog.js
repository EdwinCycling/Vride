/** Cosmetic vRide road bikes. All use the live rider contact and animation rig. */
const bike = (id, label, rows) => Object.freeze({
  id, label,
  paints: Object.freeze(rows.map(([id, label, hex, accent]) => Object.freeze({id, label, hex, accent})))
});
export const RIDE_BIKE_MODELS = Object.freeze([
  bike('madone', 'Trek Madone', [
    ['ruby', 'Ruby Red', '#c82d42', '#512735'],
    ['ice', 'Ice Blue', '#619eca', '#d2e7ec'],
    ['pearl', 'Pearl White', '#e4dfd1', '#874044'],
    ['carbon', 'Carbon Black', '#303b46', '#303b46']
  ]),
  bike('aeroad', 'Canyon Aeroad CFR', [
    ['pearl', 'Pearl White', '#ecebe4', '#292e34'],
    ['sand', 'Sand', '#c7a576', '#704e47'],
    ['cyan', 'Cyan', '#12b5aa', '#283851'],
    ['signal', 'Signal Orange', '#e66124', '#f0d47a'],
    ['carbon', 'Carbon Black', '#31353d', '#31353d']
  ])
]);
export function resolveRideBike(modelId, paintId) {
  const bike = RIDE_BIKE_MODELS.find(b => b.id === modelId) || RIDE_BIKE_MODELS[0];
  const paint = bike.paints.find(p => p.id === paintId) || bike.paints[0];
  return {modelId: bike.id, paintId: paint.id, hex: paint.hex, accent: paint.accent};
}
export function chooseAIRideBike(stableRiderId) {
  let hash = 2166136261;
  for (const c of String(stableRiderId)) hash = Math.imul(hash ^ c.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const bike = RIDE_BIKE_MODELS[hash % RIDE_BIKE_MODELS.length];
  const paint = bike.paints[(hash >>> 4) % bike.paints.length];
  return resolveRideBike(bike.id, paint.id);
}
