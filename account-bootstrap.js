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
  window.vrideAccountUid = uid || null;
  let activeUid = null;
  const initialValues = Object.create(null);
  const accountPath = location.pathname.endsWith('/account.html') || location.pathname === '/account.html';
  const marker = name => name === 'vride-firebase-uid' || name.startsWith('vride-cloud-conflict:') || name.startsWith('vride-cloud-revision:');
  const scoped = name => {
    if (!appKeys.test(String(name)) || marker(String(name))) return name;
    return `${uid ? `account:${uid}` : 'pending'}:${name}`;
  };
  const LANGUAGES = new Set(['en', 'nl', 'de']);
  let applyingAccountLanguage = false;
  const emitCloudStatus = detail => {
    window.vrideCloudStatus = detail;
    window.dispatchEvent(new CustomEvent('vride-cloud-status', { detail }));
  };

  for (const key of [
    'vride-settings-v1', 'vride-world-map-setup', 'vride-gpx-library-v1', 'vride-custom-route',
    'icsa-activities-v1', 'golden-hour-ride-log', 'icsa-export-preferences', 'golden-hour-ride-hills',
    'vride-live-sharing-consent-v1',
  ]) initialValues[key] = uid ? rawGet.call(localStorage, `account:${uid}:${key}`) : null;

  Storage.prototype.getItem = function(name) {
    if (this === localStorage && marker(String(name))) return rawGet.call(this, name);
    return rawGet.call(this, this === localStorage ? scoped(name) : name);
  };
  Storage.prototype.setItem = function(name, value) {
    if (this === localStorage && marker(String(name))) return rawSet.call(this, name, value);
    const actual = this === localStorage ? scoped(name) : name;
    rawSet.call(this, actual, value);
    if (this === localStorage && uid && ['vride-settings-v1','vride-world-map-setup','vride-gpx-library-v1','vride-custom-route','icsa-activities-v1','golden-hour-ride-log','icsa-export-preferences','golden-hour-ride-hills','vride-live-sharing-consent-v1'].includes(String(name))) {
      window.dispatchEvent(new CustomEvent('vride-local-storage-changed', { detail: { key: String(name) } }));
    }
  };
  Storage.prototype.removeItem = function(name) {
    if (this === localStorage && marker(String(name))) return rawRemove.call(this, name);
    const actual = this === localStorage ? scoped(name) : name;
    rawRemove.call(this, actual);
    if (this === localStorage && uid && ['vride-settings-v1','vride-world-map-setup','vride-gpx-library-v1','vride-custom-route','icsa-activities-v1','golden-hour-ride-log','icsa-export-preferences','golden-hour-ride-hills','vride-live-sharing-consent-v1'].includes(String(name))) {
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
    const signIn = document.createElement('a'); signIn.href = '/'; signIn.textContent = 'Back to sign-in'; signIn.style.cssText = 'display:block;margin-top:14px;color:#d4f268';
    main.append(title, detail, retry, signIn);
    document.body.replaceChildren(main);
  };

  import('./firebase/vride-firebase.js').then(({ auth, onAuthStateChanged, syncUserStorage, watchUserStorage }) => {
    let stopCloudWatch = null;
    onAuthStateChanged(auth, async user => {
      if (user && activeUid === user.uid) return; // same owner is not a storage transition
      window.dispatchEvent(new CustomEvent('vride-auth-state-changing'));
      if (stopCloudWatch) await stopCloudWatch().catch(() => {});
      stopCloudWatch = null;
      window.vrideFlushCloudStorage = null;
      window.vrideFlushSettingsStorage = null;
      if (!user) {
        if (!accountPath) document.documentElement.style.visibility = 'hidden';
        window.vrideAccountUid = null;
        activeUid = null;
        uid = null;
        rawRemove.call(localStorage, 'vride-firebase-uid');
        sessionStorage.removeItem('vride-firebase-ready');
        if (!accountPath) location.replace('/');
        return;
      }
      window.vrideAccountUid = user.uid;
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
        const { getUserProfile, saveUserProfile } = await import('./firebase/vride-firebase.js');
        await new Promise(resolve => {
          if (window.ICSA_I18N) resolve();
          else document.addEventListener('icsa:i18n-ready', resolve, { once: true });
        });
        if (activeUid === uid && window.ICSA_I18N) {
          const languageKey = `account:${uid}:vride-language-v1`;
          const localLanguage = rawGet.call(localStorage, languageKey);
          let profile = null;
          let profileLoaded = true;
          try { profile = await getUserProfile(uid); }
          catch { profileLoaded = false; }
          if (activeUid === uid) {
            const language = LANGUAGES.has(profile?.language) ? profile.language : LANGUAGES.has(localLanguage) ? localLanguage : window.ICSA_I18N.language;
            rawSet.call(localStorage, languageKey, language);
            if (window.ICSA_I18N.language !== language) {
              applyingAccountLanguage = true;
              try { window.ICSA_I18N.setLanguage(language); }
              finally { applyingAccountLanguage = false; }
            }
            if (profileLoaded && !LANGUAGES.has(profile?.language)) {
              try { await saveUserProfile({ language }, uid); }
              catch { profileLoaded = false; }
            }
            if (!profileLoaded) sync.errors.push({ key: 'language', message: 'Your language is saved on this device but could not sync.' });
          }
        }
        sessionStorage.setItem('vride-firebase-ready', uid);
        emitCloudStatus({ state: sync.errors.length ? 'error' : 'ready', ...sync });
        const cloudWatch = watchUserStorage(uid);
        stopCloudWatch = cloudWatch.stop;
        window.vrideFlushCloudStorage = cloudWatch.flush;
        window.vrideFlushSettingsStorage = () => cloudWatch.flush([
          'vride-settings-v1', 'golden-hour-ride-hills', 'icsa-export-preferences', 'vride-live-sharing-consent-v1',
        ]);
        if (sync.hydrated.length) { location.reload(); return; }
        document.documentElement.style.visibility = '';
      } catch (error) {
        emitCloudStatus({ state: 'error', message: error?.message || 'Could not initialize cloud storage.' });
        sessionStorage.setItem('vride-firebase-ready', uid);
        document.documentElement.style.visibility = '';
      }
    }, showBootstrapError);
    document.addEventListener('icsa:languagechange', event => {
      const language = event.detail?.language;
      const languageUid = activeUid;
      if (applyingAccountLanguage || !languageUid || languageUid !== uid || !LANGUAGES.has(language)) return;
      rawSet.call(localStorage, `account:${languageUid}:vride-language-v1`, language);
      import('./firebase/vride-firebase.js').then(({ saveUserProfile }) => saveUserProfile({ language }, languageUid)).catch(error => {
        emitCloudStatus({ state: 'error', key: 'language', message: error?.message || 'Your language is saved on this device but could not sync.' });
      });
    });
  }).catch(error => {
    emitCloudStatus({ state: 'error', message: error?.message || 'Firebase could not be loaded.' });
    showBootstrapError('Firebase could not be loaded. Retry when the connection is available or open account sign-in. Your local data has been kept.');
  });
})();
