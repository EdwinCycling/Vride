(() => {
  const box = document.createElement('aside');
  box.id = 'onlineRidersPanel';
  box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:10000;background:#202622;color:#fff;padding:12px;border-radius:8px;font:13px system-ui;max-width:320px;box-shadow:0 3px 18px #0006';
  box.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>Live riders</strong>
      <span id="vr-collapsed-count" hidden style="font-size:12px;font-weight:650"></span>
      <span id="vr-share-state" role="status" style="font-size:11px;padding:3px 7px;border-radius:999px;background:#454b46;white-space:nowrap;flex:none">Checking…</span>
      <button id="vr-collapse" type="button" aria-expanded="true" aria-label="Collapse live riders" style="border:0;border-radius:6px;background:#ffffff20;color:#fff;padding:3px 8px;font:inherit;font-size:17px;line-height:1;cursor:pointer">−</button>
    </div>
    <div id="vr-panel-body">
      <div id="vr-connection" role="status" style="margin-top:7px;font-size:12px;color:#d9e3dc">Live connection: Connecting…</div>
      <div id="vr-riders" aria-live="polite" style="margin:6px 0">Connecting to live riders…</div>
      <button id="vr-open-riders" type="button" hidden style="border:1px solid #69736b;border-radius:6px;background:#303a33;color:#fff;padding:6px 9px;font:inherit;cursor:pointer">Show live riders</button>
      <small style="display:block;margin:7px 0;color:#cad2cc">You only see riders who are currently riding and have live sharing enabled.</small>
      <details><summary>Account and live sharing</summary><div id="vr-user"></div><label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0"><input id="vr-share" type="checkbox"><span>Share my virtual route position during a ride</span></label><small>Your virtual route position is shared only during an active ride. Other riders see an anonymous label unless you separately share your first name and watts. Your real GPS location is not shared.</small><label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0"><input id="vr-share-details" type="checkbox"><span>Share my first name and live watts with other riders</span></label><small>Your first name and rounded power are shared only while live sharing is on and a ride is active.</small><p id="vr-message" role="status"></p><div id="vr-conflicts"></div><button id="vr-out" type="button">Sign out</button></details>
    </div>
    <dialog id="vr-riders-dialog" aria-labelledby="vr-riders-title" style="width:min(440px,calc(100vw - 32px));max-height:80vh;overflow:auto;border:1px solid #69736b;border-radius:12px;background:#202622;color:#fff;padding:16px;box-shadow:0 12px 40px #0008">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 id="vr-riders-title" style="margin:0;font:600 17px system-ui">Live riders</h2><button id="vr-close-riders" type="button" style="border:1px solid #69736b;border-radius:6px;background:#303a33;color:#fff;padding:6px 9px;font:inherit;cursor:pointer">Close</button></div>
      <p id="vr-riders-dialog-status" role="status" aria-live="polite"></p>
      <div id="vr-riders-dialog-list" style="display:grid;gap:8px"></div>
    </dialog>`;
  const landing = document.getElementById('landing');
  const landingHero = landing?.querySelector('#launcherCommunityHost');
  const launcherVisible = () => !landing || !landing.classList.contains('hidden');
  let renderHudVisibility = () => { box.hidden = !launcherVisible(); };
  window.vrideOtherRiders = [];
  const placeAccountPanel = () => {
    const host = landingHero && launcherVisible() ? landingHero : document.body;
    if (box.parentElement !== host) host.appendChild(box);
    renderHudVisibility();
  };
  placeAccountPanel();
  if (landing && landingHero) new MutationObserver(placeAccountPanel).observe(landing, { attributes: true, attributeFilter: ['class'] });
  const list = box.querySelector('#vr-riders');
  const connection = box.querySelector('#vr-connection');
  const shareState = box.querySelector('#vr-share-state');
  const collapsedCount = box.querySelector('#vr-collapsed-count');
  const collapseButton = box.querySelector('#vr-collapse');
  const panelBody = box.querySelector('#vr-panel-body');
  const showRidersButton = box.querySelector('#vr-open-riders');
  const ridersDialog = box.querySelector('#vr-riders-dialog');
  const ridersDialogStatus = box.querySelector('#vr-riders-dialog-status');
  const ridersDialogList = box.querySelector('#vr-riders-dialog-list');
  const message = box.querySelector('#vr-message');
  const sharing = box.querySelector('#vr-share');
  const shareDetails = box.querySelector('#vr-share-details');
  const conflicts = box.querySelector('#vr-conflicts');
  const accountDetails = box.querySelector('details');
  const accountUser = box.querySelector('#vr-user');
  const signOutButton = box.querySelector('#vr-out');
  const accountSlot = document.createElement('div');
  accountDetails.before(accountSlot);
  accountSlot.append(accountDetails);
  // Manual account/sync choices remain available even while an empty live HUD
  // is genuinely hidden, including when a climb occupies the normal dock.
  const accountDialog = document.createElement('dialog');
  accountDialog.id = 'vr-account-dialog';
  accountDialog.setAttribute('aria-labelledby', 'vr-account-dialog-title');
  accountDialog.style.cssText = 'width:min(440px,calc(100vw - 32px));max-height:80vh;overflow:auto;border:1px solid #69736b;border-radius:12px;background:#202622;color:#fff;padding:16px;box-shadow:0 12px 40px #0008';
  accountDialog.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 id="vr-account-dialog-title" data-i18n="Account and live sharing" style="margin:0;font:600 17px system-ui">Account and live sharing</h2><button id="vr-close-account" data-i18n="Close" type="button">Close</button></div><div id="vr-account-dialog-body"></div>';
  document.body.append(accountDialog);
  let accountWasOpen = false;
  accountDialog.querySelector('#vr-close-account').addEventListener('click', () => accountDialog.close());
  accountDialog.addEventListener('close', () => {
    accountSlot.append(accountDetails);
    accountDetails.open = accountWasOpen;
    renderHudVisibility();
  });
  const collapseKey = 'vride-live-riders-collapsed-v1';
  function setCollapsed(collapsed, persist = true) {
    box.classList.toggle('is-collapsed', collapsed);
    panelBody.hidden = collapsed;
    shareState.hidden = collapsed;
    collapsedCount.hidden = !collapsed;
    collapseButton.textContent = collapsed ? '+' : '−';
    collapseButton.setAttribute('aria-expanded', String(!collapsed));
    collapseButton.setAttribute('aria-label', collapsed ? 'Expand live riders' : 'Collapse live riders');
    collapsedCount.title = 'Expand live riders to see connection status';
    if (persist) try { localStorage.setItem(collapseKey, collapsed ? '1' : '0'); } catch {}
  }
  let startCollapsed = true;
  try { startCollapsed = localStorage.getItem(collapseKey) !== '0'; } catch {}
  setCollapsed(startCollapsed, false);
  collapsedCount.textContent = '—';
  collapseButton.addEventListener('click', () => setCollapsed(!box.classList.contains('is-collapsed')));
  box.querySelector('#vr-close-riders').addEventListener('click', () => ridersDialog.close());
  const openAccountDialog = () => {
    if (!accountDialog.open) {
      accountWasOpen = accountDetails.open;
      accountDialog.querySelector('#vr-account-dialog-title').textContent = window.ICSA_I18N?.t('Account and live sharing') || 'Account and live sharing';
      accountDialog.querySelector('#vr-close-account').textContent = window.ICSA_I18N?.t('Close') || 'Close';
      accountDialog.querySelector('#vr-account-dialog-body').append(accountDetails);
      accountDetails.open = true;
      accountDialog.showModal();
    }
  };
  window.vrideOpenLiveSharing = openAccountDialog;
  window.vrideOpenCloudSync = () => {
    document.getElementById('settingsOverlay')?.classList.remove('open');
    openAccountDialog();
    accountDetails.open = true;
    (conflicts.childElementCount ? conflicts : message).scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  Promise.all([import('./firebase/vride-firebase.js'), import('./assets/live-riders-hud-policy.mjs')]).then(async ([firebase, { liveRidersHudState }]) => {
    const { auth, onAuthStateChanged, signOutUser, resolveStorageConflict, database, databaseSdk } = firebase;
    const { createRealtimePresence } = await import('./firebase/realtime-presence.mjs');
    const presence = createRealtimePresence({ database, auth, databaseSdk });
    const consentKey = 'vride-live-sharing-consent-v1';
    const detailsConsentKey = userId => `vride-live-sharing-details-consent-v1:${userId}`;
    const translate = source => window.ICSA_I18N?.t(source) || source;
    let uid = null;
    let firstName = '';
    let stopPresence = null;
    let presenceGeneration = 0;
    let connectionKnown = false;
    let firebaseConnected = false;
    let ridersLoaded = false;
    let liveStatusError = false;
    let currentRiders = [];

    function renderRiderDialog() {
      ridersDialogList.replaceChildren();
      if (!selectedSharing()) { ridersDialogStatus.textContent = 'Turn on live sharing to view riders.'; return; }
      if (!connectionKnown || !firebaseConnected) { ridersDialogStatus.textContent = 'Live riders are unavailable until the connection returns.'; return; }
      if (liveStatusError) { ridersDialogStatus.textContent = 'Live rider status could not be updated.'; return; }
      if (!ridersLoaded) { ridersDialogStatus.textContent = 'Checking live riders…'; return; }
      ridersDialogStatus.textContent = currentRiders.length ? `${currentRiders.length} riders riding now` : 'No other riders are riding right now.';
      for (const rider of currentRiders) {
        const row = document.createElement('article');
        row.style.cssText = 'border:1px solid #ffffff20;border-radius:9px;padding:10px 12px;background:#ffffff08';
        const name = document.createElement('strong');
        name.textContent = rider.firstName || rider.name;
        const detail = document.createElement('div');
        detail.style.cssText = 'margin-top:5px;color:#d2d9d3;font-size:12px';
        const route = document.createElement('span');
        route.textContent = rider.routeName || rider.route;
        const power = document.createElement('span');
        power.textContent = Number.isFinite(rider.powerW) ? `${Math.round(rider.powerW)} W` : 'Power not shared';
        detail.append(route, document.createTextNode(' · '), power);
        row.append(name, detail);
        ridersDialogList.append(row);
      }
    }

    async function completeStravaOAuthReturn() {
      const url = new URL(location.href);
      const outcome = url.searchParams.get('strava_oauth');
      if (!outcome) return;
      const state = url.searchParams.get('state') || '';
      const returnPath = sessionStorage.getItem('vride-strava-return') === '/ride.html' ? '/ride.html' : '/';
      let result = outcome === 'complete' ? 'connected' : 'failed';
      if (outcome === 'complete') {
        try {
          const response = await firebase.authorizedFetch('/api/strava/complete', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state }),
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(body.error || 'Strava could not finish connecting.');
        } catch (error) { result = 'failed'; message.textContent = error.message || 'Strava could not finish connecting.'; }
      }
      sessionStorage.removeItem('vride-strava-return');
      url.searchParams.delete('strava_oauth');
      url.searchParams.delete('state');
      const target = new URL(returnPath, location.origin);
      target.searchParams.set('strava', result);
      location.replace(target.toString());
    }

    const selectedSharing = () => sharing.checked;
    showRidersButton.addEventListener('click', () => {
      renderRiderDialog();
      if (!ridersDialog.open) ridersDialog.showModal();
    });
    function stop() {
      presenceGeneration++;
      if (stopPresence) { stopPresence(); stopPresence = null; }
      connectionKnown = false;
      firebaseConnected = false;
      ridersLoaded = false;
      liveStatusError = false;
      currentRiders = [];
      renderLiveStatus();
    }
    function renderCollapsedCount() {
      if (!selectedSharing() || !connectionKnown || !firebaseConnected || !ridersLoaded || liveStatusError) {
        collapsedCount.textContent = '—';
        return;
      }
      collapsedCount.textContent = currentRiders.length === 1 ? '1 rider' : `${currentRiders.length} riders`;
    }
    function renderLiveStatus() {
      const state = liveRidersHudState({launcherVisible:launcherVisible(),rideActive:window.vrideLiveRideActive===true,uid,
        sharing:selectedSharing(),connectionKnown,connected:firebaseConnected,rosterLoaded:ridersLoaded,error:liveStatusError,riders:currentRiders});
      window.vrideOtherRiders = state.riders;
      box.hidden = !state.visible;
      if (box.hidden && ridersDialog.open) ridersDialog.close();
      renderCollapsedCount();
      showRidersButton.hidden = !selectedSharing();
      const setListText = text => {
        list.textContent = text;
        if (ridersDialog.open) renderRiderDialog();
      };
      if (!selectedSharing()) {
        connection.textContent = 'Live connection: off — turn on sharing';
        connection.style.color = '#d9e3dc';
        setListText('Turn on live sharing to see riders who are currently riding.');
        return;
      }
      if (!connectionKnown) {
        connection.textContent = 'Live connection: Connecting…';
        connection.style.color = '#f3d982';
        setListText('Connecting to live riders…');
        return;
      }
      if (!firebaseConnected) {
        connection.textContent = 'Live connection: Not available';
        connection.style.color = '#f2b1a8';
        setListText('Live rider list is not available until the connection returns.');
        return;
      }
      connection.textContent = 'Live connection: Connected';
      connection.style.color = '#9fe2b1';
      if (liveStatusError) {
        setListText('Live rider status could not be updated.');
        return;
      }
      if (!ridersLoaded) {
        setListText('Checking who is riding…');
        return;
      }
      if (!currentRiders.length) {
        setListText('No other riders are riding right now.');
        return;
      }
      setListText(currentRiders.length === 1 ? '1 rider riding now' : `${currentRiders.length} riders riding now`);
    }
    renderHudVisibility = renderLiveStatus;
    window.addEventListener('vride-live-ride-state', renderLiveStatus);
    renderLiveStatus();
    function updateSharingStatus() {
      const enabled = selectedSharing();
      shareState.textContent = enabled ? 'Live sharing is on' : 'Live sharing is off';
      shareState.style.background = enabled ? '#245d43' : '#454b46';
      shareState.style.color = enabled ? '#d9ffdf' : '#fff';
    }
    function start() {
      stop();
      updateSharingStatus();
      if (!uid || !selectedSharing()) { renderLiveStatus(); return; }
      const generation = presenceGeneration;
      try {
        stopPresence = presence.start({
          getRideState: () => {
            const state = window.vrideRideState;
            if (!state) return state;
            if (!shareDetails.checked) {
              const { powerW, ...positionOnly } = state;
              return positionOnly;
            }
            return { ...state, firstName };
          },
          isSharingEnabled: selectedSharing,
          onConnection: connected => {
            if (generation !== presenceGeneration) return;
            connectionKnown = true;
            firebaseConnected = connected === true;
            ridersLoaded = false;
            liveStatusError = false;
            currentRiders = [];
            renderLiveStatus();
          },
          onRiders: riders => {
            if (generation !== presenceGeneration || !firebaseConnected) return;
            currentRiders = Array.isArray(riders) ? riders : [];
            ridersLoaded = true;
            liveStatusError = false;
            renderLiveStatus();
          },
          onError: error => {
            if (generation !== presenceGeneration) return;
            liveStatusError = true;
            ridersLoaded = false;
            currentRiders = [];
            message.textContent = error?.message || 'Could not update live sharing.';
            renderLiveStatus();
          },
        });
        message.textContent = '';
      } catch (error) {
        connectionKnown = true;
        firebaseConnected = false;
        liveStatusError = true;
        message.textContent = error?.message || 'Could not start live sharing.';
        renderLiveStatus();
      }
    }

    function renderConflicts() {
      conflicts.replaceChildren();
      const keys = firebase.cloudStorageKeys.filter(key => localStorage.getItem(`vride-cloud-conflict:${uid}:${key}`) === 'pending');
      if (!keys.length) return;
      const heading = document.createElement('p');
      heading.textContent = 'Local and cloud copies differ. Choose which copy to keep:';
      conflicts.append(heading);
      for (const key of keys) {
        const row = document.createElement('div');
        row.style.cssText = 'border-top:1px solid #505750;padding:6px 0';
        const label = document.createElement('span'); label.textContent = key;
        const localButton = document.createElement('button'); localButton.type = 'button'; localButton.textContent = 'Keep this browser';
        const cloudButton = document.createElement('button'); cloudButton.type = 'button'; cloudButton.textContent = 'Use cloud copy';
        localButton.onclick = () => resolveConflict(key, 'local');
        cloudButton.onclick = () => resolveConflict(key, 'cloud');
        row.append(label, localButton, cloudButton); conflicts.append(row);
      }
    }
    async function resolveConflict(key, choice) {
      try {
        await resolveStorageConflict(uid, key, choice);
        renderConflicts();
        message.textContent = `${key} conflict resolved.`;
        const remaining = firebase.cloudStorageKeys.filter(item => localStorage.getItem(`vride-cloud-conflict:${uid}:${item}`) === 'pending');
        const detail = { state: 'ready', conflicts: remaining, errors: [] };
        window.vrideCloudStatus = detail;
        window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail }));
      }
      catch (error) { message.textContent = error?.message || 'Could not resolve the data conflict.'; }
    }

    onAuthStateChanged(auth, user => {
      uid = user?.uid || null;
      if (!uid) { stop(); location.replace('/'); return; }
      accountUser.textContent = user.displayName || user.email || 'Google account';
      firstName = String(user.displayName || '').trim().split(/\s+/)[0].slice(0, 32);
      sharing.checked = localStorage.getItem(consentKey) === '1';
      shareDetails.checked = localStorage.getItem(detailsConsentKey(uid)) === '1';
      renderConflicts();
      start();
    }, error => { uid = null; stop(); shareState.textContent = 'Sharing status unavailable'; connection.textContent = 'Live connection: Could not be confirmed'; list.textContent = 'Sign-in status is unavailable.'; message.textContent = error?.message || ''; });

    window.addEventListener('vride-auth-state-changing', () => { uid = null; sharing.checked = false; stop(); if (accountDialog.open) accountDialog.close(); });

    sharing.addEventListener('change', async () => {
      localStorage.setItem(consentKey, sharing.checked ? '1' : '0');
      start();
      message.textContent = translate('Saving live-sharing preference to your account…');
      try {
        const result = await window.vrideFlushSettingsStorage?.();
        if (!result?.ok) throw new Error('sync-failed');
        message.textContent = translate('Live-sharing preference saved to your account.');
      } catch {
        message.textContent = translate('Could not save live-sharing preference to your account.');
      }
    });
    shareDetails.addEventListener('change', () => {
      localStorage.setItem(detailsConsentKey(uid), shareDetails.checked ? '1' : '0');
      start();
      message.textContent = translate('Live name and power sharing preference saved on this browser.');
    });
    signOutButton.addEventListener('click', async event => {
      event.currentTarget.disabled = true;
      stop();
      try {
        const syncResult = await window.vrideFlushCloudStorage?.();
        if (syncResult && !syncResult.ok) throw new Error(syncResult.errors[0]?.message || 'Some account changes could not be saved.');
        await signOutUser();
        Storage.prototype.removeItem.call(localStorage, 'vride-firebase-uid');
        sessionStorage.removeItem('vride-firebase-ready');
        location.replace('/');
      } catch (error) { message.textContent = error?.message || 'Could not sign out.'; event.currentTarget.disabled = false; }
    });
    window.addEventListener('vride-cloud-status', event => {
      const detail = event.detail || {};
      if (detail.state === 'error') message.textContent = detail.message || `${detail.errors?.length || 0} cloud save(s) failed; local data is still available.`;
      else if (detail.state === 'ready') message.textContent = detail.conflicts?.length ? `${detail.conflicts.length} sync conflict(s) need a choice below.` : 'Personal data sync is ready.';
      else if (detail.state === 'saved') message.textContent = `${detail.key} saved to your account.`;
      else if (detail.state === 'local-delete') message.textContent = `${detail.key} was removed on this device; its cloud copy is retained for safety.`;
      renderConflicts();
    });
    completeStravaOAuthReturn().catch(error => { message.textContent = error?.message || 'Strava callback failed.'; });
  }).catch(error => {
    window.vrideOtherRiders = [];
    renderHudVisibility = () => { box.hidden = !launcherVisible(); };
    renderHudVisibility();
    shareState.textContent = 'Sharing status unavailable';
    connection.textContent = 'Live connection: Could not be confirmed';
    list.textContent = 'Firebase could not be loaded.';
    message.textContent = error?.message || 'Check your connection and try again.';
  });
})();
