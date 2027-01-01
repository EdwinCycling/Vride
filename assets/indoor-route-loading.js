(() => {
  const dialog = document.getElementById('indoorRouteLoadingDialog');
  if (!dialog) return;
  const title = dialog.querySelector('[data-loading-route]');
  const message = dialog.querySelector('[data-loading-message]');
  const progress = dialog.querySelector('progress');
  const steps = [...dialog.querySelectorAll('[data-loading-step]')];
  const cancel = dialog.querySelector('[data-loading-cancel]');
  const reload = window.__vrideIndoorReload;
  function showStep(index, text, percent = null) {
    if (!dialog.open) return;
    for (let i = 0; i < steps.length; i++) {
      steps[i].dataset.state = i < index ? 'done' : i === index ? 'current' : 'next';
      if (i === index) steps[i].setAttribute('aria-current', 'step');
      else steps[i].removeAttribute('aria-current');
    }
    if (message.textContent !== text) message.textContent = text;
    if (Number.isFinite(percent)) {
      progress.max = 100;
      progress.value = Math.max(0, Math.min(100, percent));
    } else progress.removeAttribute('value');
  }
  function begin(name, {boot = false} = {}) {
    document.documentElement.dataset.indoorRouteLoading = 'true';
    dialog.dataset.boot = String(boot);
    dialog.dataset.failed = 'false';
    title.textContent = name || 'Gekozen route';
    cancel.textContent = boot ? 'Terug naar start' : 'Annuleren';
    if (!dialog.open) dialog.showModal();
    showStep(boot ? 1 : 0, boot ? 'Routegegevens en 3D-onderdelen laden…' : 'Je routekeuze verwerken…');
  }
  function boot(stage, percent) {
    if (!reload || !dialog.open || dialog.dataset.boot !== 'true' || dialog.dataset.failed === 'true') return;
    let text = 'Routegegevens en 3D-onderdelen laden…';
    if (/textures|embedded-textures/.test(stage)) text = 'Landschapstexturen laden…';
    else if (/webgl|module-imports/.test(stage)) text = '3D-omgeving voorbereiden…';
    else if (/route-setup|course-data/.test(stage)) text = 'Routegeometrie voorbereiden…';
    else if (/terrain-grid/.test(stage)) text = 'Hoogtes van het terrein berekenen…';
    else if (/terrain-colors|terrain-lighting|terrain-ready/.test(stage)) text = 'Terrein en verlichting opbouwen…';
    else if (/road-build|roadside-detail/.test(stage)) text = 'Weg en bermen opbouwen…';
    else if (/meadow|trees|buildings|scenery|spectators|nearby-people/.test(stage)) text = 'Landschap en omgevingsdetails laden…';
    else if (/weather|cockpit|first-frame|first-render|ride-ready/.test(stage)) text = 'De ritweergave voorbereiden…';
    showStep(1, text, percent);
  }
  function devices() { showStep(2, 'Apparaatinstellingen openen…'); }
  function finish() {
    if (dialog.open) dialog.close();
    delete document.documentElement.dataset.indoorRouteLoading;
  }
  function fail(text = 'De route kon niet worden voorbereid. Probeer het opnieuw.') {
    if (!dialog.open) return;
    dialog.dataset.failed = 'true';
    message.textContent = text;
    progress.removeAttribute('value');
    progress.hidden = true;
    cancel.textContent = dialog.dataset.boot === 'true' ? 'Terug naar start' : 'Terug';
  }
  function cancelLoad() {
    if (dialog.dataset.boot === 'true') {
      try { sessionStorage.removeItem('vride-indoor-preparation-resume'); } catch {}
      location.replace(location.pathname);
      return;
    }
    window.dispatchEvent(new Event('vride:indoor-load-cancel'));
  }
  cancel.addEventListener('click', cancelLoad);
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancelLoad(); });
  const originalBegin = begin;
  window.vrideIndoorLoad = {
    begin(name, options) { progress.hidden = false; originalBegin(name, options); },
    boot, devices, finish, fail,
    get open() { return dialog.open; }
  };
  if (reload) window.vrideIndoorLoad.begin(reload.route?.name, {boot:true});
})();
