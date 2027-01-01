import test from 'node:test';
import assert from 'node:assert/strict';
import { createBluetoothPowerMeters, decodeCyclingPowerMeasurement, powerMeterLocationMatches, POWER_METER_STORAGE_KEY } from '../assets/bluetooth-power-meters.mjs';

const bytes = (...values) => new DataView(Uint8Array.from(values).buffer);
function emitter() {
  const listeners = new Map();
  return { addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    emit(type, target = this) { for (const fn of [...(listeners.get(type) || [])]) fn({ target, isTrusted: true }); } };
}
function device(id, location = 0) {
  const measurement = Object.assign(emitter(), { value: bytes(0, 0, 0, 0), async startNotifications() {} });
  const service = { async getCharacteristic(name) { return name === 'sensor_location' ? { async readValue() { return bytes(location); } } : measurement; } };
  const dev = Object.assign(emitter(), { id, name: id, measurement });
  dev.gatt = { connected: false, async connect() { this.connected = true; return { async getPrimaryService() { return service; } }; },
    disconnect() { this.connected = false; dev.emit('gattserverdisconnected'); } };
  dev.send = (watts, flags = 0, balance = 0) => { measurement.value = bytes(flags, 0, watts & 255, (watts >> 8) & 255, balance); measurement.emit('characteristicvaluechanged'); };
  return dev;
}
function fixture(devices, initial = null) {
  const values = new Map(initial ? [[POWER_METER_STORAGE_KEY, JSON.stringify(initial)]] : []), events = [], timers = [];
  let choice = null, clock = 0;
  const api = { async requestDevice(options) { assert.deepEqual(options.filters, [{ services: ['cycling_power'] }]); if (!choice) throw Object.assign(Error(), { name: 'NotFoundError' }); return choice; },
    async getDevices() { return devices; } };
  const meters = createBluetoothPowerMeters({ bluetooth: () => api, storage: { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) },
    isTrainer: id => id === 'trainer', now: () => ++clock, onConnect: (role, token) => events.push(['connect', role, token]),
    onSample: (role, token, measurement, at) => events.push(['sample', role, token, measurement, at]), onDisconnect: (role, token) => events.push(['disconnect', role, token]),
    schedule: fn => { timers.push(fn); return fn; }, cancel: fn => { const i = timers.indexOf(fn); if (i >= 0) timers.splice(i, 1); } });
  return { meters, events, timers, values, choose: d => { choice = d; } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('Cycling Power decodes signed watts and only a known left balance', () => {
  assert.deepEqual(decodeCyclingPowerMeasurement(bytes(3, 0, 250, 0, 97)), { watts: 250, balance: 48.5 });
  assert.deepEqual(decodeCyclingPowerMeasurement(bytes(1, 0, 255, 255, 100)), { watts: -1, balance: null });
  assert.equal(decodeCyclingPowerMeasurement(bytes(0, 0, 1)), null);
  assert.equal(powerMeterLocationMatches('left', 7), true); assert.equal(powerMeterLocationMatches('left', 8), false);
  assert.equal(powerMeterLocationMatches('right', 16), false); assert.equal(powerMeterLocationMatches('right', null), true);
});

test('pair, receive, reconnect after drop, ignore old notifications, and forget', async () => {
  const meter = device('pedals', 16), f = fixture([meter]); f.choose(meter);
  assert.equal(await f.meters.pair('total'), true); meter.send(240, 3, 100);
  assert.deepEqual(f.events.at(-1)[3], { watts: 240, balance: 50 });
  const token = f.events[0][2]; meter.gatt.disconnect(); assert.equal(f.meters.snapshot().slots.total.status, 'disconnected');
  meter.send(999); assert.equal(f.events.at(-1)[0], 'disconnect'); assert.equal(f.timers.length, 1);
  f.timers.shift()(); await flush(); assert.equal(f.meters.snapshot().slots.total.status, 'connected');
  assert.notEqual(f.events.at(-1)[2], token); meter.send(0); assert.equal(f.events.at(-1)[3].watts, 0);
  f.meters.forget('total'); assert.equal(meter.gatt.connected, false); assert.equal(f.meters.snapshot().slots.total.saved, false);
});

test('split roles reject trainer, same device and wrong side; cancelled chooser keeps connection', async () => {
  const left = device('left', 7), right = device('right', 8), trainer = device('trainer', 16), f = fixture([left, right]);
  f.meters.setMode('split'); f.choose(trainer); assert.equal(await f.meters.pair('left'), false);
  assert.equal(f.meters.snapshot().slots.left.status, 'duplicate');
  f.choose(right); assert.equal(await f.meters.pair('left'), false); assert.equal(f.meters.snapshot().slots.left.status, 'side');
  f.choose(left); assert.equal(await f.meters.pair('left'), true);
  assert.equal(await f.meters.pair('right'), false); assert.equal(f.meters.snapshot().slots.right.status, 'duplicate');
  f.choose(right); assert.equal(await f.meters.pair('right'), true);
  f.choose(null); assert.equal(await f.meters.pair('left'), false); assert.equal(left.gatt.connected, true);
  left.send(90); right.send(110); assert.deepEqual(f.events.slice(-2).map(x => [x[1], x[3].watts]), [['left', 90], ['right', 110]]);
  f.meters.setMode('total'); assert.equal(left.gatt.connected, false); assert.equal(right.gatt.connected, false);
  assert.equal(f.meters.snapshot().slots.left.saved, true);
});

test('restore only saved browser permissions and expose missing permission', async () => {
  const meter = device('pedals'), f = fixture([meter], { mode: 'total', devices: { total: { id: 'pedals', name: 'pedals' } } });
  await f.meters.restore(); assert.equal(f.meters.snapshot().slots.total.status, 'connected');
  const missing = fixture([], { mode: 'total', devices: { total: { id: 'missing', name: '' } } });
  await missing.meters.restore(); assert.equal(missing.meters.snapshot().slots.total.status, 'permission');
});
