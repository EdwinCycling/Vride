// Keep launcher clicks while the ride module is still initializing.
(() => {
  const destinations = '#openRouteLibrary,#openRideHistory,#openTrainingWorkspace,#openExploreWorkspace,#openSettingsTile,#stravaHomeTile';
  let ready = false, pending = null, dialog = null;

  function closeNotice() {
    if (dialog?.open) dialog.close();
  }

  function showFailure() {
    if (!dialog?.open) return;
    const language = window.ICSA_I18N?.language || document.documentElement.lang;
    dialog.querySelector('p').textContent = language === 'nl' ? 'De bediening kon niet worden geladen. Vernieuw de pagina om opnieuw te proberen.' : language === 'de' ? 'Die Bedienung konnte nicht geladen werden. Bitte lade die Seite neu.' : 'The controls could not be loaded. Reload the page to try again.';
    dialog.querySelector('button').textContent = language === 'nl' ? 'Pagina vernieuwen' : language === 'de' ? 'Seite neu laden' : 'Reload page';
  }

  function showNotice(tile) {
    const language = window.ICSA_I18N?.language || document.documentElement.lang;
    const nl = language === 'nl', de = language === 'de';
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'launcherStartupNotice';
      dialog.setAttribute('aria-labelledby', 'launcherStartupTitle');
      dialog.innerHTML = '<div style="padding:24px;min-width:min(320px,75vw)"><h2 id="launcherStartupTitle" style="margin:0 0 10px"></h2><p role="status" style="margin:0 0 18px"></p><button type="button"></button></div>';
      document.body.append(dialog);
      dialog.querySelector('button').addEventListener('click', () => {
        if (window.__ICSA_BOOT?.failure || failed) { window.location.reload(); return; }
        pending = null; closeNotice();
      });
      dialog.addEventListener('cancel', () => { pending = null; });
    }
    dialog.querySelector('h2').textContent = tile.querySelector('.launcher-entry-title')?.textContent || (nl ? 'Openen' : 'Opening');
    dialog.querySelector('p').textContent = nl ? 'Dit venster wordt geopend…' : de ? 'Dieses Fenster wird geöffnet…' : 'Opening this window…';
    dialog.querySelector('button').textContent = nl ? 'Annuleren' : de ? 'Abbrechen' : 'Cancel';
    if (!dialog.open) dialog.showModal();
    if (window.__ICSA_BOOT?.failure || failed) showFailure();
  }

  let failed = false;
  window.addEventListener('error', event => {
    if (event.target?.tagName !== 'SCRIPT' || event.target.type !== 'module') return;
    failed = true;
    showFailure();
  }, true);

  document.addEventListener('click', event => {
    const tile = event.target.closest?.(destinations);
    if (ready || !tile || event.target.closest('#stravaHomeSync')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    pending = tile;
    showNotice(tile);
  }, true);

  window.addEventListener('vride-launcher-ready', () => {
    if (ready) return;
    ready = true;
    const tile = pending;
    pending = null;
    closeNotice();
    // Let the remaining synchronous initialization finish before invoking the handler.
    if (tile?.isConnected) setTimeout(() => { if (tile.isConnected && !document.querySelector('#landing.hidden')) tile.click(); }, 0);
  }, { once: true });
})();
