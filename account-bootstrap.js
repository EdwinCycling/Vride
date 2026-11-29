// Scope browser state to the Firebase UID before the app's inline scripts run.
// When auth/cloud initialization is pending, keep early boot writes in a separate
// pending namespace until the app is ready; never attach legacy data implicitly.
(() => {
  const appKeys = /^(?:icsa-|vride-|golden-hour-ride-)/;
  const rawGet = Storage.prototype.getItem;
  const rawSet = Storage.prototype.setItem;
  const rawRemove = Storage.prototype.removeItem;
  window.vrideStorageRaw = { get: rawGet, set: rawSet, remove: rawRemove };
  let uid = rawGet.call(localStorage, 'vride-firebase-uid');
  let activeUid = null;
  const initialValues = Object.create(null);
  const accountPath = location.pathname.endsWith('/account.html') || location.pathname === '/account.html';
  const marker = name => name === 'vride-firebase-uid' || name.startsWith('vride-cloud-conflict:') || name.startsWith('vride-cloud-revision:');
  const scoped = name => {
    if (!appKeys.test(String(name)) || marker(String(name))) return name;
    return `${uid ? `account:${uid}` : 'pending'}:${name}`;
  };

  for (const key of [
    'vride-settings-v1', 'vride-world-map-setup', 'vride-gpx-library-v1', 'vride-custom-route',
    'icsa-activities-v1', 'golden-hour-ride-log', 'icsa-export-preferences', 'golden-hour-ride-hills',
  ]) initialValues[key] = uid ? rawGet.call(localStorage, `account:${uid}:${key}`) : null;

  Storage.prototype.getItem = function(name) {
    if (this === localStorage && marker(String(name))) return rawGet.call(this, name);
    return rawGet.call(this, this === localStorage ? scoped(name) : name);
  };
  Storage.prototype.setItem = function(name, value) {
    if (this === localStorage && marker(String(name))) return rawSet.call(this, name, value);
    const actual = this === localStorage ? scoped(name) : name;
    rawSet.call(this, actual, value);
    if (this === localStorage && uid && ['vride-settings-v1','vride-world-map-setup','vride-gpx-library-v1','vride-custom-route','icsa-activities-v1','golden-hour-ride-log','icsa-export-preferences','golden-hour-ride-hills'].includes(String(name))) {
      window.dispatchEvent(new CustomEvent('vride-local-storage-changed', { detail: { key: String(name) } }));
    }
  };
  Storage.prototype.removeItem = function(name) {
    if (this === localStorage && marker(String(name))) return rawRemove.call(this, name);
    const actual = this === localStorage ? scoped(name) : name;
    rawRemove.call(this, actual);
    if (this === localStorage && uid && ['vride-settings-v1','vride-world-map-setup','vride-gpx-library-v1','vride-custom-route','icsa-activities-v1','golden-hour-ride-log','icsa-export-preferences','golden-hour-ride-hills'].includes(String(name))) {
      window.dispatchEvent(new CustomEvent('vride-local-storage-changed', { detail: { key: String(name) } }));
    }
  };

  if (accountPath) return;
  document.documentElement.style.visibility = 'hidden';

  const showBootstrapError = message => {
    document.documentElement.style.visibility = '';
    const main = document.createElement('main');
    main.style.cssText = 'max-width:480px;margin:15vh auto;padding:28px;background:#272c29;color:#fff;border-radius:12px;font:16px system-ui;line-height:1.5';
    const title = document.createElement('h1'); title.textContent = 'VRide sign-in unavailable';
    const detail = document.createElement('p'); detail.textContent = message || 'VRide could not verify your account. Your local data has been kept.';
    const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Try again';
    retry.addEventListener('click', () => location.reload());
    const signIn = document.createElement('a'); signIn.href = '/account.html'; signIn.textContent = 'Open account sign-in'; signIn.style.cssText = 'display:block;margin-top:14px;color:#d4f268';
    main.append(title, detail, retry, signIn);
    document.body.replaceChildren(main);
  };

  import('./firebase/vride-firebase.js').then(({ auth, onAuthStateChanged, syncUserStorage, watchUserStorage }) => {
    let stopCloudWatch = null;
    onAuthStateChanged(auth, async user => {
      window.dispatchEvent(new CustomEvent('vride-auth-state-changing'));
      if (stopCloudWatch) await stopCloudWatch().catch(() => {});
      stopCloudWatch = null;
      window.vrideFlushCloudStorage = null;
      if (!user) {
        rawRemove.call(localStorage, 'vride-firebase-uid');
        sessionStorage.removeItem('vride-firebase-ready');
        if (!accountPath) location.replace('/account.html');
        return;
      }
      if (activeUid === user.uid) return;
      activeUid = user.uid;
      if (uid !== user.uid) {
        uid = user.uid;
        rawSet.call(localStorage, 'vride-firebase-uid', uid);
        for (const key of Object.keys(initialValues)) initialValues[key] = rawGet.call(localStorage, `account:${uid}:${key}`);
        location.reload();
        return;
      }
      try {
        const sync = await syncUserStorage(uid, { initialValues });
        sessionStorage.setItem('vride-firebase-ready', uid);
        window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: sync.errors.length ? 'error' : 'ready', ...sync } }));
        stopCloudWatch = watchUserStorage(uid);
        window.vrideFlushCloudStorage = stopCloudWatch;
        if (sync.hydrated.length) { location.reload(); return; }
        document.documentElement.style.visibility = '';
      } catch (error) {
        window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: 'error', message: error?.message || 'Could not initialize cloud storage.' } }));
        sessionStorage.setItem('vride-firebase-ready', uid);
        document.documentElement.style.visibility = '';
      }
    }, showBootstrapError);
  }).catch(error => {
    window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail: { state: 'error', message: error?.message || 'Firebase could not be loaded.' } }));
    showBootstrapError('Firebase could not be loaded. Retry when the connection is available or open account sign-in. Your local data has been kept.');
  });
})();
