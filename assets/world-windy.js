/** Canyon wind follows the road, modelling wind funnelled through a twisting gorge. */
export function windyCanyonWind(distanceMeters) {
  const d = Math.max(0, Number(distanceMeters) || 0);
  const beaufort = 4 + Math.min(3, Math.floor((d % 4000) / 1000));
  const speed = [0, 1, 3, 5, 7, 10, 12, 15][beaufort];
  const angle = Math.sin(d / 400) * 0.25;
  return { beaufort, speed, angle, along: speed * Math.cos(angle), across: speed * Math.sin(angle) };
}
