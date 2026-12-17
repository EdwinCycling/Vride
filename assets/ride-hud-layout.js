/** Dock existing HUD widgets without changing ride state or registering per-frame handlers. */
export function mountRideHudLayout() {
  const landing = document.getElementById('landing');
  if (!landing || document.getElementById('rideHudDock')) return;
  const dock = document.createElement('div');
  dock.id = 'rideHudDock';
  dock.hidden = true;
  dock.innerHTML = `
    <div class="ride-dock-controls"></div>
    <div class="ride-dock-body">
      <div class="ride-dock-lane ride-dock-info"></div>
      <div class="ride-dock-lane ride-dock-center"></div>
      <div class="ride-dock-lane ride-dock-route"></div>
    </div>
    <div class="ride-dock-footer"></div>`;
  document.body.append(dock);
  const placed = new Map();
  const slots = Object.fromEntries(['controls', 'info', 'center', 'route', 'footer'].map(slot => [slot, dock.querySelector('.ride-dock-' + slot)]));
  const groups = {
    controls: ['#ctl', '#rideActionRow'],
    info: ['#metrics.sidebar', '.race-hud', '#timeTrialHud', '#trackLapHud', '#zoneHud', '#windRose', '#climbKmMarker'],
    center: ['#routeStartPrompt', '#pedalStartPrompt', '#worldCircuitHud', '#welcomeToast', '#riderGreeting'],
    route: ['#junctionSign', '#surfaceStatus', '#liveRouteStatus', '#climbEventHud', '#rideGpxMap', '#pacerPanel', '#onlineRidersPanel'],
    footer: ['#rideProfilePanel', '#metrics:not(.sidebar)', '#consentBanner', '#credit']
  };
  function update() {
    const riding = landing.classList.contains('hidden');
    dock.hidden = !riding;
    if (!riding) {
      // Restore existing layout on route selection / ride end, including the account panel.
      for (const [node, mark] of placed) {
        const launcherHead = node.id === 'onlineRidersPanel' && landing.querySelector('.launcher-head');
        if (launcherHead) launcherHead.append(node);
        else if (mark.parentNode) mark.before(node);
        mark.remove();
      }
      placed.clear();
      return;
    }
    for (const [group, selectors] of Object.entries(groups)) {
      const expected = selectors.map(selector => document.querySelector(selector)).filter(Boolean);
      expected.forEach((node, index) => {
        if (!placed.has(node)) {
          const mark = document.createComment('ride widget: ' + (node.id || node.className));
          node.before(mark);
          placed.set(node, mark);
        }
        // Insert in order without moving an already correctly placed element (focus stays put).
        if (slots[group].children[index] !== node) slots[group].insertBefore(node, slots[group].children[index] ?? null);
      });
    }
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; update(); });
  }
  new MutationObserver(schedule).observe(landing, { attributes: true, attributeFilter: ['class'] });
  const metrics = document.getElementById('metrics');
  if (metrics) new MutationObserver(schedule).observe(metrics, { attributes: true, attributeFilter: ['class'] });
  // Some widgets are lazily inserted into body after the ride starts.
  new MutationObserver(schedule).observe(document.body, { childList: true });
  const launcher = landing.querySelector('.launcher-head');
  if (launcher) new MutationObserver(schedule).observe(launcher, { childList: true });
  update();
}
mountRideHudLayout();
