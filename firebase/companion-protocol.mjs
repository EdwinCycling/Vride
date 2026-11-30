// Validation runs on the desktop, which remains authoritative for the ride.
const ID = /^[a-f0-9-]{36}$/i;
const DIRECTIONS = new Set(['left', 'straight', 'right']);

export function createCommandValidator(initialSequence = 0) {
  let lastSequence = Number.isSafeInteger(initialSequence) && initialSequence >= 0 ? initialSequence : 0;
  const seen = new Set();
  return function validate(command, state, now = Date.now()) {
    if (!command || typeof command !== 'object' || !ID.test(command.id || '') ||
        !Number.isSafeInteger(command.sequence) || command.sequence <= lastSequence ||
        !Number.isFinite(command.sentAt) || Math.abs(now - command.sentAt) > 5000 || seen.has(command.id)) return false;
    const allowed = command.type === 'start' ? state.phase === 'ready' :
      command.type === 'pause' ? state.phase === 'riding' :
      command.type === 'resume' ? state.phase === 'paused' :
      command.type === 'end' ? ['riding', 'paused'].includes(state.phase) && typeof command.save === 'boolean' :
      command.type === 'direction' && DIRECTIONS.has(command.direction) &&
        Array.isArray(state.directions) && state.directions.includes(command.direction) &&
        typeof state.junctionId === 'string' && command.junctionId === state.junctionId;
    if (!allowed) return false;
    lastSequence = command.sequence;
    seen.add(command.id);
    return true;
  };
}
