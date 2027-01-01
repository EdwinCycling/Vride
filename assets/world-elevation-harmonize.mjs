export function harmonizeWorldRouteElevations(graph) {
  const profiles = new Map(), nodeHeights = new Map(graph.nodes.map(node => [node.id, { sum: 0, count: 0, node }]));
  for (const segment of graph.segments) {
    const length = Math.max(1, Number(segment.lengthMeters) || 1);
    const profile = (Array.isArray(segment.elevationProfile) ? segment.elevationProfile : [])
      .filter(point => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
      .map(point => [Math.max(0, Math.min(length, Number(point[0]))), Number(point[1])])
      .sort((a, b) => a[0] - b[0]);
    if (!profile.length) {
      const base = Number.isFinite(Number(segment.profileBaseMeters)) ? Number(segment.profileBaseMeters) : 0;
      profile.push([0, base], [length, base]);
    }
    if (profile[0][0] > 0) profile.unshift([0, profile[0][1]]); else profile[0][0] = 0;
    if (profile.at(-1)[0] < length) profile.push([length, profile.at(-1)[1]]); else profile.at(-1)[0] = length;
    profiles.set(segment.id, profile);
    for (const [nodeId, height] of [[segment.from, profile[0][1]], [segment.to, profile.at(-1)[1]]]) {
      const entry = nodeHeights.get(nodeId);
      if (entry) { entry.sum += height; entry.count++; }
    }
  }
  const heightAtNode = new Map([...nodeHeights].map(([id, entry]) => {
    const explicit = Number(entry.node.elevationMeters);
    return [id, Number.isFinite(explicit) ? explicit : entry.sum / Math.max(1, entry.count)];
  }));
  for (const segment of graph.segments) {
    const profile = profiles.get(segment.id), startOffset = heightAtNode.get(segment.from) - profile[0][1], endOffset = heightAtNode.get(segment.to) - profile.at(-1)[1];
    for (const point of profile) {
      const ratio = point[0] / Math.max(1, Number(segment.lengthMeters) || 1);
      point[1] += startOffset + (endOffset - startOffset) * ratio;
    }
    // Road mesh, terrain fitting, scenery and runtime sampling share this exact profile.
    segment.elevationProfile = profile;
  }
}
