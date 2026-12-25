import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommandValidator, executeCompanionCommand } from '../firebase/companion-protocol.mjs';

const id = '12345678-1234-4234-8234-123456789abc';
const command = { id, sequence: 1, sentAt: 10000, type: 'pause' };

test('accepts a current valid command once', () => {
  const validate = createCommandValidator();
  assert.equal(validate(command, { phase: 'riding' }, 10000), true);
  assert.equal(validate(command, { phase: 'riding' }, 10000), false);
});
test('rejects stale commands and invalid ride transitions', () => {
  const validate = createCommandValidator();
  assert.equal(validate(command, { phase: 'riding' }, 16000), false);
  assert.equal(validate(command, { phase: 'paused' }, 10000), false);
});
test('accepts only an offered direction for the current junction', () => {
  const validate = createCommandValidator();
  const turn = { ...command, type: 'direction', direction: 'right', junctionId: 'a' };
  assert.equal(validate(turn, { junctionId: 'b', directions: ['right'] }, 10000), false);
  assert.equal(validate(turn, { junctionId: 'a', directions: ['left'] }, 10000), false);
  assert.equal(validate(turn, { junctionId: 'a', directions: ['right'] }, 10000), true);
});

test('end commands must choose whether to save, and a reloaded controller keeps sequence state', () => {
  const end = { ...command, type: 'end', save: true };
  const validate = createCommandValidator(4);
  assert.equal(validate({ ...end, sequence: 4 }, { phase: 'riding' }, 10000), false);
  assert.equal(validate({ ...end, sequence: 5, save: undefined }, { phase: 'riding' }, 10000), false);
  assert.equal(validate({ ...end, sequence: 5 }, { phase: 'riding' }, 10000), true);
});

test('acknowledges controls only when the desktop performs them', () => {
  let phase = 'ready', saved, direction;
  const actions = {
    start: () => (phase = 'riding', true),
    togglePause: () => { phase = phase === 'riding' ? 'paused' : 'riding'; },
    getPhase: () => phase,
    finish: save => (saved = save, phase = 'ended', true),
    chooseDirection: (choice, junction) => (direction = [choice, junction], true)
  };
  for (const command of [{ type: 'start' }, { type: 'pause' }, { type: 'resume' },
    { type: 'direction', direction: 'right', junctionId: 'fork' }, { type: 'end', save: false }]) {
    assert.equal(executeCompanionCommand(command, actions).accepted, true);
  }
  assert.equal(phase, 'ended');
  assert.equal(saved, false);
  assert.deepEqual(direction, ['right', 'fork']);
  assert.equal(executeCompanionCommand({ type: 'pause' }, actions).accepted, false);
  assert.equal(executeCompanionCommand({ type: 'start' }, { start: () => { throw Error('failed'); } }).accepted, false);
});
