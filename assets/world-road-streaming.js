/** Divide a road range into spatially bounded pieces with matching endpoints. */
export function splitRoadRange(sample, mapLength, from = 0, to = 1, chunkLength = 400) {
  const count = Math.max(1, Math.ceil((to - from) * mapLength / chunkLength));
  const result = [];
  for (let i = 0; i < count; i++) {
    const start = from + (to - from) * i / count, end = from + (to - from) * (i + 1) / count;
    const samples = Math.max(1, Math.ceil((end - start) * mapLength / 25));
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let j = 0; j <= samples; j++) {
      const [x,z] = sample(start + (end - start) * j / samples);
      minX = Math.min(minX,x); maxX = Math.max(maxX,x); minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
    }
    result.push({from:start,to:end,minX:minX-30,maxX:maxX+30,minZ:minZ-30,maxZ:maxZ+30});
  }
  return result;
}
export function roadChunkDistance(chunk,x,z) {
  return Math.hypot(Math.max(chunk.minX-x,0,x-chunk.maxX),Math.max(chunk.minZ-z,0,z-chunk.maxZ));
}
/** Preserve already-loaded chunks in the hysteresis band to avoid rebuilds. */
export function roadChunkAction(distance, loaded, loadRadius=3000, unloadRadius=3600) {
  return loaded ? (distance > unloadRadius ? 'unload' : 'keep') : (distance < loadRadius ? 'load' : 'keep');
}
