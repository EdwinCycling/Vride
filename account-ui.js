(() => {
  const box = document.createElement('aside');
  box.id = 'onlineRidersPanel';
  box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:10000;background:#202622;color:#fff;padding:12px;border-radius:8px;font:13px system-ui;max-width:290px;box-shadow:0 3px 18px #0006';
  box.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>Live riders</strong>
      <span id="vr-share-state" role="status" style="font-size:11px;padding:3px 7px;border-radius:999px;background:#454b46;white-space:nowrap;flex:none">Checking…</span>
    </div>
    <div id="vr-connection" role="status" style="margin-top:7px;font-size:12px;color:#d9e3dc">Live connection: Connecting…</div>
    <div id="vr-riders" aria-live="polite" style="margin:6px 0">Connecting to live riders…</div>
    <small style="display:block;color:#cad2cc">You only see riders who are currently riding and have live sharing enabled.</small>
    <details><summary>Account and live sharing</summary><div id="vr-user"></div><label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0"><input id="vr-share" type="checkbox"><span>Share my virtual route position during a ride</span></label><small>Your virtual route position is shared only during an active ride. Other riders see your anonymous label; your real GPS location is not shared.</small><p id="vr-message" role="status"></p><div id="vr-conflicts"></div><button id="vr-out" type="button">Sign out</button></details>`;
  const landing = document.getElementById('landing');
  const landingHero = landing?.querySelector('.launcher-head');
  const placeAccountPanel = () => {
    const host = landing && landingHero && !landing.classList.contains('hidden') ? landingHero : document.body;
    if (box.parentElement !== host) host.appendChild(box);
  };
  placeAccountPanel();
  if (landing && landingHero) new MutationObserver(placeAccountPanel).observe(landing, { attributes: true, attributeFilter: ['class'] });
  const list = box.querySelector('#vr-riders');
  const connection = box.querySelector('#vr-connection');
  const shareState = box.querySelector('#vr-share-state');
  const message = box.querySelector('#vr-message');
  const sharing = box.querySelector('#vr-share');
  const conflicts = box.querySelector('#vr-conflicts');
  const accountDetails = box.querySelector('details');
  window.vrideOpenCloudSync = () => {
    document.getElementById('settingsOverlay')?.classList.remove('open');
    accountDetails.open = true;
    (conflicts.childElementCount ? conflicts : message).scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  import('./firebase/vride-firebase.js').then(async firebase => {
    const { auth, onAuthStateChanged, signOutUser, resolveStorageConflict, database, databaseSdk } = firebase;
    const { createRealtimePresence } = await import('./firebase/realtime-presence.mjs');
    const presence = createRealtimePresence({ database, auth, databaseSdk });
    const consentKey = 'vride-live-sharing-consent-v1';
    const translate = source => window.ICSA_I18N?.t(source) || source;
    let uid = null;
    let stopPresence = null;
    let connectionKnown = false;
    let firebaseConnected = false;
    let ridersLoaded = false;
    let liveStatusError = false;
    let currentRiders = [];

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
    function stop() { if (stopPresence) { stopPresence(); stopPresence = null; } }
    function renderLiveStatus() {
      window.vrideOtherRiders = currentRiders;
      if (!selectedSharing()) {
        connection.textContent = 'Live connection: off — turn on sharing';
        connection.style.color = '#d9e3dc';
        list.textContent = 'Turn on live sharing to see riders who are currently riding.';
        return;
      }
      if (!connectionKnown) {
        connection.textContent = 'Live connection: Connecting…';
        connection.style.color = '#f3d982';
        list.textContent = 'Connecting to live riders…';
        return;
      }
      if (!firebaseConnected) {
        connection.textContent = 'Live connection: Not available';
        connection.style.color = '#f2b1a8';
        list.textContent = 'Live rider list is not available until the connection returns.';
        return;
      }
      connection.textContent = 'Live connection: Connected';
      connection.style.color = '#9fe2b1';
      if (liveStatusError) {
        list.textContent = 'Live rider status could not be updated.';
        return;
      }
      if (!ridersLoaded) {
        list.textContent = 'Checking who is riding…';
        return;
      }
      if (!currentRiders.length) {
        list.textContent = 'No other riders are riding right now.';
        return;
      }
      list.replaceChildren();
      list.textContent = currentRiders.length === 1 ? '1 rider riding now' : `${currentRiders.length} riders riding now`;
      for (const rider of currentRiders) {
        const row = document.createElement('div');
        row.textContent = `${rider.name} · ${rider.route}`;
        list.append(row);
      }
    }
    function updateSharingStatus() {
      const enabled = selectedSharing();
      shareState.textContent = enabled ? 'Live sharing is on' : 'Live sharing is off';
      shareState.style.background = enabled ? '#245d43' : '#454b46';
      shareState.style.color = enabled ? '#d9ffdf' : '#fff';
    }
    function start() {
      stop();
      updateSharingStatus();
      connectionKnown = false;
      firebaseConnected = false;
      ridersLoaded = false;
      liveStatusError = false;
      currentRiders = [];
      if (!uid || !selectedSharing()) { renderLiveStatus(); return; }
      try {
        stopPresence = presence.start({
          getRideState: () => window.vrideRideState,
          isSharingEnabled: selectedSharing,
          onConnection: connected => {
            connectionKnown = true;
            firebaseConnected = connected === true;
            ridersLoaded = false;
            liveStatusError = false;
            if (!firebaseConnected) currentRiders = [];
            renderLiveStatus();
          },
          onRiders: riders => {
            currentRiders = riders;
            ridersLoaded = true;
            liveStatusError = false;
            renderLiveStatus();
          },
          onError: error => {
            liveStatusError = true;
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
      box.querySelector('#vr-user').textContent = user.displayName || user.email || 'Google account';
      sharing.checked = localStorage.getItem(consentKey) === '1';
      renderConflicts();
      start();
    }, error => { shareState.textContent = 'Sharing status unavailable'; connection.textContent = 'Live connection: Could not be confirmed'; list.textContent = 'Sign-in status is unavailable.'; message.textContent = error?.message || ''; });

    window.addEventListener('vride-auth-state-changing', () => { stop(); uid = null; });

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
    box.querySelector('#vr-out').addEventListener('click', async event => {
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
    shareState.textContent = 'Sharing status unavailable';
    connection.textContent = 'Live connection: Could not be confirmed';
    list.textContent = 'Firebase could not be loaded.';
    message.textContent = error?.message || 'Check your connection and try again.';
  });
})();
