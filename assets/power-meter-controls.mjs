const roleLabels = { total: 'Power meter', left: 'Left power sensor', right: 'Right power sensor' };
const statusLabels = { idle: 'Not paired', choosing: 'Choose a device in the browser', connecting: 'Connecting',
  connected: 'Connected', disconnected: 'Disconnected', permission: 'Browser permission missing. Pair again.',
  side: 'Sensor location does not match this side.', duplicate: 'Choose a different device from the trainer and other sensors.' };

export function mountPowerMeterControls(host, { meters, translate = x => x, bluetoothAvailable = () => true,
  getSelected = () => null } = {}) {
  const t = translate;
  host.innerHTML = `<fieldset class="power-meter-controls">
    <legend></legend><label class="power-meter-mode"><span></span><select data-power-mode><option value="total"></option><option value="split"></option></select></label>
    <p class="device-note" data-power-help></p>
    ${['total', 'left', 'right'].map(role => `<div class="power-meter-slot" data-power-role="${role}">
      <strong data-power-name></strong><span data-power-status role="status"></span><span data-power-reading></span>
      <div class="power-meter-actions"><button type="button" class="secondary" data-power-action="connect"></button>
      <button type="button" class="secondary" data-power-action="pair"></button><button type="button" class="secondary" data-power-action="forget"></button></div>
    </div>`).join('')}
    <p class="device-note" data-power-selected role="status" aria-live="polite"></p>
  </fieldset>`;
  const root = host.querySelector('fieldset'), mode = root.querySelector('[data-power-mode]');
  const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
  function render() {
    const snapshot = meters.snapshot(), available = bluetoothAvailable();
    setText(root.querySelector('legend'), t('External power meter (optional)'));
    setText(root.querySelector('.power-meter-mode span'), t('Power meter setup'));
    setText(mode.options[0], t('One meter (total power)'));
    setText(mode.options[1], t('Two separate sensors (left + right)'));
    mode.value = snapshot.mode; mode.disabled = !available;
    setText(root.querySelector('[data-power-help]'), t(snapshot.mode === 'split'
      ? 'Use this only when each sensor sends its own side. Both sides must be fresh before their watts are added.'
      : 'Most dual-sided meters send total power through one connection. Bluetooth Cycling Power is required.'));
    for (const role of ['total', 'left', 'right']) {
      const row = root.querySelector(`[data-power-role="${role}"]`), slot = snapshot.slots[role];
      row.hidden = snapshot.mode === 'total' ? role !== 'total' : role === 'total';
      setText(row.querySelector('[data-power-name]'), `${t(roleLabels[role])}${slot.name ? ` · ${slot.name}` : ''}`);
      setText(row.querySelector('[data-power-status]'), t(statusLabels[slot.status] || statusLabels.idle));
      const recent = slot.reading && performance.now() - slot.reading.at <= 2600;
      const reading = slot.status === 'connected' ? recent ? `${Math.round(Math.max(0, slot.reading.watts))} W` : t('Waiting for power data.') : '';
      setText(row.querySelector('[data-power-reading]'), reading);
      const connect = row.querySelector('[data-power-action="connect"]'), pair = row.querySelector('[data-power-action="pair"]'), forget = row.querySelector('[data-power-action="forget"]');
      const busy = ['choosing', 'connecting'].includes(slot.status), connected = slot.status === 'connected';
      setText(connect, t(slot.saved ? 'Reconnect power meter' : 'Connect power meter'));
      connect.hidden = connected; connect.disabled = !available || busy;
      setText(pair, t('Choose another meter')); pair.hidden = !slot.saved; pair.disabled = !available || busy;
      setText(forget, t('Forget power meter')); forget.hidden = !slot.saved; forget.disabled = busy;
    }
    const selected = getSelected();
    const source = selected?.source?.startsWith('meter:') ? t('External power meter is used for ride power.')
      : selected?.source?.startsWith('trainer:') ? t('Trainer power is used for ride power.') : t('Waiting for power data.');
    setText(root.querySelector('[data-power-selected]'), available ? source : t('Web Bluetooth is unavailable in this browser.'));
  }
  mode.addEventListener('change', () => { meters.setMode(mode.value); render(); });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-power-action]');
    if (!button || !root.contains(button)) return;
    const role = button.closest('[data-power-role]').dataset.powerRole, action = button.dataset.powerAction;
    if (action === 'forget') meters.forget(role);
    else if (action === 'pair' || (action === 'connect' && !meters.snapshot().slots[role].saved)) void meters.pair(role);
    else if (action === 'connect') void meters.reconnect(role);
    render();
  });
  render();
  return Object.freeze({ render });
}
