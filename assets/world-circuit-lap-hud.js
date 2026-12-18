export function circuitLapInfo(progressMeters, lapLengthMeters) {
  if (!Number.isFinite(progressMeters) || !Number.isFinite(lapLengthMeters) || lapLengthMeters <= 0) return null;
  const progress = Math.max(0, progressMeters);
  const completed = Math.floor((progress + 1e-6) / lapLengthMeters);
  const distance = Math.max(0, progress - completed * lapLengthMeters);
  const half = distance >= lapLengthMeters / 2;
  return { lap: completed + 1, distance, remaining: lapLengthMeters - distance, checkpoint: completed * 2 + Number(half) };
}

export function circuitLapCheckpoint(previous, current) {
  if (!current) return null;
  if (!previous) return { type: 'start', lap: current.lap };
  if (current.checkpoint <= previous.checkpoint) return null;
  if (current.checkpoint % 2) return { type: 'half', lap: current.lap, remaining: current.remaining };
  return { type: 'finish', lap: current.lap - 1, next: current.lap };
}
