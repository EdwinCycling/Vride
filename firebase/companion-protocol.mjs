// Validation runs on the desktop, which remains authoritative for the ride.
import { cameraIndex } from '../assets/ride-view-controls.mjs';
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
      command.type === 'view' ? ['riding', 'paused'].includes(state.phase) && cameraIndex(command.cameraView) >= 0 :
      command.type === 'visibility' ? ['riding', 'paused'].includes(state.phase) && typeof command.visible === 'boolean' :
      command.type === 'direction' && DIRECTIONS.has(command.direction) &&
        Array.isArray(state.directions) && state.directions.includes(command.direction) &&
        typeof state.junctionId === 'string' && command.junctionId === state.junctionId;
    if (!allowed) return false;
    lastSequence = command.sequence;
    seen.add(command.id);
    return true;
  };
}

/** Execute an already validated command before acknowledging it to the phone. */
export function executeCompanionCommand(command, actions) {
  let accepted = false;
  try {
    if (command.type === 'start') accepted = !!actions.start?.();
    else if (command.type === 'pause' || command.type === 'resume') {
      actions.togglePause?.();
      accepted = actions.getPhase?.() === (command.type === 'pause' ? 'paused' : 'riding');
    } else if (command.type === 'end') accepted = !!actions.finish?.(command.save);
    else if (command.type === 'view') accepted = !!actions.setCamera?.(command.cameraView);
    else if (command.type === 'visibility') accepted = !!actions.setVisibility?.(command.visible);
    else if (command.type === 'direction') accepted = !!actions.chooseDirection?.(command.direction, command.junctionId);
  } catch { accepted = false; }
  return {
    accepted,
    message: accepted ? 'Bediening uitgevoerd.' : command.type === 'direction'
      ? 'Dit routepunt is inmiddels voorbij. Kies bij het volgende punt.'
      : 'De computer kon deze bediening niet uitvoeren.'
  };
}
