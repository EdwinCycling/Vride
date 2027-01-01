// Web Bluetooth exposes BLE Cycling Power, not ANT+. A normal dual-sided
// meter usually sends total watts through one connection. Split mode is for
// devices that each transmit only their own side.
export const POWER_METER_STORAGE_KEY = 'vride-power-meters-v1';
const ROLES = ['total', 'left', 'right'];
const activeRoles = mode => mode === 'split' ? ['left', 'right'] : ['total'];

export function decodeCyclingPowerMeasurement(value) {
  try {
    if (!value || value.byteLength < 4) return null;
    const flags = value.getUint16(0, true), watts = value.getInt16(2, true);
    // Bit 1 identifies a left reference. With no reference, balance is unknown.
    const balance = (flags & 3) === 3 && value.byteLength >= 5 ? value.getUint8(4) / 2 : null;
    return { watts, balance: balance !== null && balance <= 100 ? balance : null };
  } catch { return null; }
}

export function powerMeterLocationMatches(role, location) {
  if (role === 'total' || location == null || location === 0) return true;
  return role === 'left' ? [5, 7].includes(location) : role === 'right' && [6, 8].includes(location);
}

export function createBluetoothPowerMeters({ bluetooth = () => navigator.bluetooth, storage, isTrainer = () => false,
  disabled = () => false, now = () => performance.now(), onConnect = () => {}, onSample = () => {},
  onDisconnect = () => {}, onState = () => {}, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let saved = { mode: 'total', devices: {} };
  try {
    const data = JSON.parse(storage?.getItem(POWER_METER_STORAGE_KEY) || 'null');
    if (data && ['total', 'split'].includes(data.mode)) {
      saved.mode = data.mode;
      for (const role of ROLES) if (typeof data.devices?.[role]?.id === 'string') {
        saved.devices[role] = { id: data.devices[role].id, name: String(data.devices[role].name || '') };
      }
    }
  } catch {}
  const slots = Object.fromEntries(ROLES.map(role => [role, { device: null, token: null, characteristic: null,
    listener: null, disconnected: null, reading: null, status: 'idle', generation: 0, retry: null, attempts: 0 }]));
  const opening = new Map();
  const within = promise => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('timeout')), 8000);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
  const persist = () => { try { storage?.setItem(POWER_METER_STORAGE_KEY, JSON.stringify(saved)); } catch {} };
  const notify = () => onState();
  const enabledRole = role => ROLES.includes(role) && activeRoles(saved.mode).includes(role);
  function clearRetry(slot) { if (slot.retry !== null) cancel(slot.retry); slot.retry = null; }
  function release(role, { forget = false, disconnect = true } = {}) {
    const slot = slots[role];
    if (!slot) return;
    slot.generation++; clearRetry(slot);
    const { device, token, characteristic, listener, disconnected } = slot;
    if (characteristic && listener) characteristic.removeEventListener('characteristicvaluechanged', listener);
    if (device && disconnected) device.removeEventListener('gattserverdisconnected', disconnected);
    Object.assign(slot, { device: null, token: null, characteristic: null, listener: null, disconnected: null,
      reading: null, status: 'idle', attempts: 0 });
    if (token) onDisconnect(role, token);
    if (disconnect && device?.gatt?.connected) try { device.gatt.disconnect(); } catch {}
    if (forget) { delete saved.devices[role]; persist(); }
    notify();
  }
  function retry(role) {
    const slot = slots[role];
    if (!enabledRole(role) || disabled() || !saved.devices[role] || slot.attempts >= 3 || slot.retry !== null) return;
    slot.retry = schedule(() => { slot.retry = null; void reconnect(role); }, [2500, 5000, 10000][slot.attempts]);
  }
  async function open(role, device, generation) {
    const slot = slots[role];
    if (isTrainer(device.id) || opening.has(device.id) || ROLES.some(r => r !== role && slots[r].device?.id === device.id)) throw Error('duplicate');
    const ticket = {}; opening.set(device.id, ticket);
    try {
      const server = await within(device.gatt.connect());
      const service = await server.getPrimaryService('cycling_power');
      const characteristic = await service.getCharacteristic('cycling_power_measurement');
      let location = null;
      try { location = (await (await service.getCharacteristic('sensor_location')).readValue()).getUint8(0); } catch {}
      if (!powerMeterLocationMatches(role, location)) throw Error('side');
      if (slot.generation !== generation || !enabledRole(role)) throw Error('cancelled');
      const token = {};
      const listener = event => {
        if (slot.token !== token || !device.gatt?.connected) return;
        const measurement = decodeCyclingPowerMeasurement(event.target.value);
        if (!measurement) return;
        const at = now();
        slot.reading = { ...measurement, at };
        onSample(role, token, measurement, at, event, device);
        notify();
      };
      const disconnected = () => {
        if (slot.token !== token) return;
        release(role, { disconnect: false });
        slot.status = 'disconnected'; notify(); retry(role);
      };
      await within(characteristic.startNotifications());
      if (slot.generation !== generation || !enabledRole(role)) throw Error('cancelled');
      Object.assign(slot, { device, token, characteristic, listener, disconnected, status: 'connected', attempts: 0 });
      characteristic.addEventListener('characteristicvaluechanged', listener);
      device.addEventListener('gattserverdisconnected', disconnected);
      saved.devices[role] = { id: device.id, name: device.name || '' }; persist();
      onConnect(role, token, device, characteristic);
      notify();
    } catch (error) {
      if (device.gatt?.connected) try { device.gatt.disconnect(); } catch {}
      throw error;
    } finally { if (opening.get(device.id) === ticket) opening.delete(device.id); }
  }
  async function reconnect(role) {
    if (!enabledRole(role) || disabled()) return false;
    const slot = slots[role], savedDevice = saved.devices[role], api = bluetooth();
    if (!savedDevice || slot.device || slot.status === 'connecting') return false;
    if (!api?.getDevices) { slot.status = 'permission'; notify(); return false; }
    clearRetry(slot);
    let generation = ++slot.generation;
    slot.status = 'connecting'; slot.attempts++; notify();
    try {
      const device = (await api.getDevices()).find(d => d.id === savedDevice.id);
      if (!device) throw Error('permission');
      if (slot.generation !== generation) return false;
      await open(role, device, generation); return true;
    } catch (error) {
      if (slot.generation !== generation) return false;
      slot.status = error.message === 'permission' ? 'permission' : error.message === 'side' ? 'side' : error.message === 'duplicate' ? 'duplicate' : 'disconnected';
      notify(); if (slot.status === 'disconnected') retry(role); return false;
    }
  }
  async function pair(role) {
    const api = bluetooth();
    if (!enabledRole(role) || disabled() || !api?.requestDevice) return false;
    const slot = slots[role];
    if (slot.status === 'connecting' || slot.status === 'choosing') return false;
    let generation = ++slot.generation;
    clearRetry(slot); slot.status = 'choosing'; notify();
    try {
      // Call the chooser directly in the user gesture.
      const device = await api.requestDevice({ filters: [{ services: ['cycling_power'] }], optionalServices: ['cycling_power'] });
      if (slot.generation !== generation) return false;
      if (isTrainer(device.id) || ROLES.some(r => r !== role && slots[r].device?.id === device.id)) throw Error('duplicate');
      if (slot.device?.id === device.id) { slot.status = 'connected'; notify(); return true; }
      // Preserve the working connection if the chooser is cancelled or the
      // selected device is rejected. Release it only after selection.
      release(role); generation = ++slot.generation; slot.status = 'connecting'; notify();
      await open(role, device, generation); return true;
    } catch (error) {
      if (slot.generation !== generation) return false;
      slot.status = slot.device ? 'connected' : error.message === 'side' ? 'side' : error.message === 'duplicate' ? 'duplicate' : error.name === 'NotFoundError' ? 'idle' : 'disconnected';
      notify(); return false;
    }
  }
  function setMode(mode) {
    if (!['total', 'split'].includes(mode) || mode === saved.mode) return;
    saved.mode = mode; persist();
    for (const role of ROLES) if (!enabledRole(role)) release(role);
    notify(); void restore();
  }
  async function restore() {
    if (disabled()) return;
    for (const role of activeRoles(saved.mode)) if (saved.devices[role]) await reconnect(role);
  }
  return Object.freeze({ pair, reconnect, setMode, restore,
    forget: role => release(role, { forget: true }),
    hasDevice: id => !!id && (opening.has(id) || ROLES.some(role => slots[role].device?.id === id || saved.devices[role]?.id === id)),
    snapshot: () => ({ mode: saved.mode, slots: Object.fromEntries(ROLES.map(role => {
      const slot = slots[role];
      return [role, { status: slot.status, name: slot.device?.name || saved.devices[role]?.name || '',
        saved: !!saved.devices[role], reading: slot.reading ? { ...slot.reading } : null }];
    })) })
  });
}
