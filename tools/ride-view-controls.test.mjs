import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  CAMERA_VIEWS, cameraIndex, nextCamera, viewVoiceCommands, parseViewVoiceCommand,
  extraCameraPose, createRideVoiceControl, bindCleanDialogVisibility
} from '../assets/ride-view-controls.mjs';
import { createCommandValidator, executeCompanionCommand } from '../firebase/companion-protocol.mjs';

test('displayed Dutch, English and German commands resolve to the intended action', () => {
  for (const language of ['nl', 'en', 'de']) {
    const commands = viewVoiceCommands(language);
    assert.deepEqual(parseViewVoiceCommand(commands[0]), { type: 'visibility', visible: false });
    assert.deepEqual(parseViewVoiceCommand(commands[1]), { type: 'visibility', visible: true });
    assert.deepEqual(parseViewVoiceCommand(commands[2]), { type: 'next' });
    CAMERA_VIEWS.forEach((view, index) => {
      assert.deepEqual(parseViewVoiceCommand(commands[index + 3]), { type: 'view', view: view.id });
      assert.equal(cameraIndex(view.id), index);
    });
  }
  assert.equal(parseViewVoiceCommand('ik wil de camera links misschien later aanpassen'), null);
  assert.equal(nextCamera('front'), 'pov');
  assert.equal(cameraIndex('unknown'), -1);
});

test('additional cameras follow the road or rider side', () => {
  const rider = { x: 10, y: 20, z: 30, tx: 1, tz: 0 };
  const samples = [];
  const sample = station => { samples.push(station); return { ...rider, x: station }; };
  assert.equal(extraCameraPose('left', rider, 100, sample).position.z, 25.8);
  assert.equal(extraCameraPose('right', rider, 100, sample).position.z, 34.2);
  assert.equal(extraCameraPose('chase', rider, 100, sample).position.x, 95);
  assert.equal(extraCameraPose('front', rider, 100, sample).position.x, 105.5);
  assert.deepEqual(samples, [95, 105.5]);
  assert.equal(extraCameraPose('pov', rider, 100, sample), null);
  assert.equal(extraCameraPose('chase', rider, 1, () => null).position.x, rider.x);
});

test('view commands require an active ride and valid values', () => {
  const base = { id: '12345678-1234-4234-8234-123456789abc', sequence: 1, sentAt: 10000 };
  const validate = createCommandValidator();
  assert.equal(validate({ ...base, type: 'view', cameraView: 'front' }, { phase: 'ready' }, 10000), false);
  assert.equal(validate({ ...base, type: 'view', cameraView: 'bogus' }, { phase: 'riding' }, 10000), false);
  assert.equal(validate({ ...base, type: 'visibility', visible: 'false' }, { phase: 'riding' }, 10000), false);
  assert.equal(validate({ ...base, type: 'view', cameraView: 'front' }, { phase: 'paused' }, 10000), true);
  assert.equal(validate({ ...base, id: '22345678-1234-4234-8234-123456789abc', sequence: 2,
    type: 'visibility', visible: false }, { phase: 'riding' }, 10000), true);
  let state;
  assert.equal(executeCompanionCommand({ type: 'view', cameraView: 'front' }, {
    setCamera: view => { state = view; return true; }
  }).accepted, true);
  assert.equal(state, 'front');
  assert.equal(executeCompanionCommand({ type: 'visibility', visible: false }, { setVisibility: () => false }).accepted, false);
});

test('database rules permit shared camera IDs and reject unknown fields', async () => {
  const rules = JSON.parse(await readFile(new URL('../firebase/database.rules.json', import.meta.url), 'utf8'));
  const session = rules.rules.companionSessions.$sessionId;
  for (const view of CAMERA_VIEWS) {
    assert.ok(session.snapshot.cameraView['.validate'].includes(view.id));
    assert.ok(session.command.cameraView['.validate'].includes(view.id));
  }
  assert.match(session.command['.validate'], /== 'view'/);
  assert.match(session.command['.validate'], /== 'visibility'/);
  assert.match(session.command.visible['.validate'], /isBoolean/);
  assert.equal(session.command.$other['.validate'], false);
});

test('speech only starts on request and ignores partial results', () => {
  const instances = [], states = [], commands = [];
  class Recognition {
    constructor() { instances.push(this); this.starts = 0; }
    start() { this.starts++; }
    stop() {}
  }
  const voice = createRideVoiceControl({ Recognition, onState: s => states.push(s), onCommand: s => commands.push(s) });
  assert.equal(instances.length, 0);
  assert.equal(voice.start(), true);
  const recognition = instances[0];
  recognition.onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'toon' } },
    { isFinal: true, 0: { transcript: 'toon alle vensters' } }] });
  assert.deepEqual(commands, ['toon alle vensters']);
  recognition.onend();
  assert.equal(recognition.starts, 2);
  recognition.onerror({ error: 'not-allowed' });
  recognition.onend();
  assert.equal(recognition.starts, 2);
  assert.equal(voice.isListening(), false);
  assert.deepEqual(states, ['listening', 'blocked']);
  assert.equal(createRideVoiceControl({ onCommand() {} }).start(), false);
});

test('clean mode restores a modal without activating its hidden controls', () => {
  const listeners = new Map();
  let clean = true, open = true, prevented = 0, stopped = 0;
  const document = {
    querySelector: () => open ? {} : null,
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type)
  };
  const unbind = bindCleanDialogVisibility(document, () => clean, value => { clean = value; });
  const event = { preventDefault: () => prevented++, stopImmediatePropagation: () => stopped++ };
  listeners.get('click')(event);
  assert.equal(clean, false); assert.equal(prevented, 1); assert.equal(stopped, 1);
  clean = true; open = false; listeners.get('keydown')(event);
  assert.equal(clean, true); assert.equal(prevented, 1);
  open = true; listeners.get('keydown')(event); assert.equal(clean, false);
  unbind(); assert.equal(listeners.size, 0);
});
