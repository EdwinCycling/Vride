import { ref, get, set, update, remove, onValue, onDisconnect, runTransaction } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { auth, database, completeRedirectSignIn, signInWithGooglePopup, onAuthStateChanged } from './vride-firebase.js';
import { createCommandValidator, executeCompanionCommand } from './companion-protocol.mjs';
import { createCompanionRouteChoices } from './companion-route-choices.mjs';
import { companionPairUrl, isLoopbackHost } from '../assets/companion-pair-url.mjs';

const $ = id => document.getElementById(id);
const dialog = $('companionDialog');
const status = $('companionDesktopStatus');
const pairButton = $('companionPairButton');
const qrPanel = $('companionQrPanel');
const SESSION_KEY = 'vride-companion-session';
const PAIR_TTL_MS = 90_000;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const $1 = value => Math.max(0, Math.round(Number.isFinite(Number(value)) ? Number(value) : 0));
let sessionId = '';
let sessionValue = null;
let validator = null;
let unsubs = [];
let publishTimer = null;
let pairTimer = null;
let commandInFlight = false;
let bootPromise;
let pairingTask = null;
let inlineError = '';
let lastPublishedAt = 0;
let publishError = '';
let viewSchemaRetryAt = 0;
const inlineHosts = [...document.querySelectorAll('[data-companion-pair-host]')];
for (const host of inlineHosts) host.append($('companionInlineTemplate').content.cloneNode(true));

function renderInlinePairing() {
  const paired = sessionValue?.status === 'paired' && !!sessionValue.companionUid;
  const pending = sessionValue?.status === 'pending';
  const expired = pending && Number(sessionValue.pairExpiresAt) <= Date.now();
  const qr = pending && !expired ? dialog.dataset.qr : '';
  const live = sessionValue?.companionOnline && lastPublishedAt && Date.now() - lastPublishedAt < 6000;
  const message = paired
    ? (publishError ? 'Ritgegevens konden niet worden bijgewerkt. Controleer de verbinding.'
      : live ? 'Telefoon verbonden en live bijgewerkt.' : 'Telefoon gekoppeld. Open vRide Remote op je telefoon.')
    : qr ? 'Scan de code met je telefoon. De code is 90 seconden geldig.' + (isLoopbackHost(location.hostname) ? ' Je telefoon opent de online vRide Remote.' : '')
    : pairingTask ? 'QR-code voorbereiden…'
    : inlineError || (expired ? 'De QR-code is verlopen. Maak een nieuwe code aan.'
      : auth.currentUser ? 'Koppel je telefoon voor live ritgegevens en bediening.' : 'Meld aan met Google om je telefoon te koppelen.');
  for (const host of inlineHosts) {
    const image = host.querySelector('[data-companion-inline-qr]');
    const label = host.querySelector('[data-companion-inline-status]');
    const action = host.querySelector('[data-companion-inline-action]');
    image.hidden = !qr;
    if (qr && image.getAttribute('src') !== qr) image.src = qr;
    if (!qr) image.removeAttribute('src');
    if (label.textContent !== message) label.textContent = message;
    action.textContent = paired || qr ? 'Koppelopties' : expired ? 'Nieuwe QR-code' : auth.currentUser ? 'Toon QR-code' : 'Aanmelden en koppelen';
    action.disabled = !!pairingTask;
  }
  $('companionRenewQr').hidden = !expired;
}

function createPairToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createQr(pairUrl) {
  const { createQrSvg } = await import('../assets/vendor/qrcode/qr-code.mjs');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(createQrSvg(pairUrl))}`;
}

function isPermissionDenied(error) {
  return /permission[-_ ]denied/i.test(`${error?.code || ''} ${error?.message || ''}`);
}

// A reservation is only a discovery pointer, not a read credential. On a
// closed or unrelated session, Firebase denies the read instead of returning
// telemetry; recovery must therefore tolerate that specific failure.
async function readDiscoverableSession(id) {
  try { return (await get(ref(database, `companionSessions/${id}`))).val(); }
  catch (error) { if (isPermissionDenied(error)) return null; throw error; }
}

async function reserveSession(user, sessionId, expiresAt, now) {
  const reference = ref(database, `companionControllers/${user.uid}`);
  let expiredSessionId = '';
  const current = await get(reference);
  let replaceableSessionId = '';
  if (current.exists()) {
    const currentValue = current.val();
    if (Number(currentValue?.expiresAt) <= now) {
      replaceableSessionId = currentValue?.sessionId || '';
    } else if (currentValue?.sessionId) {
      const value = await readDiscoverableSession(currentValue.sessionId);
      if (!value || value.controllerUid !== user.uid || value.revokedAt || value.status === 'revoked' || Number(value.expiresAt) <= now ||
          (value.status === 'pending' && Number(value.pairExpiresAt) <= now)) {
        // Never delete a record based solely on a discovery pointer.
        if (value?.controllerUid === user.uid) expiredSessionId = currentValue.sessionId;
        replaceableSessionId = currentValue.sessionId;
      }
    }
  }
  const result = await runTransaction(reference, currentValue => {
    if (currentValue && Number(currentValue.expiresAt) > now && currentValue.sessionId !== replaceableSessionId) return;
    return { sessionId, createdAt: now, expiresAt };
  });
  if (!result.committed) throw new Error('Er staat al een telefoonsessie open. Verbreek die verbinding eerst.');
  return { reference, expiredSessionId };
}

async function clearSessionReservation(user, id) {
  if (!user || !id) return;
  const reference = ref(database, `companionControllers/${user.uid}`);
  await runTransaction(reference, current => current?.sessionId === id ? null : current);
}

async function revokeSession(id) {
  const user = auth.currentUser;
  if (!user || !id) return;
  const reference = ref(database, `companionSessions/${id}`);
  const value = await readDiscoverableSession(id);
  if (value?.controllerUid === user.uid && !value.revokedAt) {
    await remove(reference);
  }
  await clearSessionReservation(user, id);
}

function updateButton() {
  const connected = !!sessionValue?.companionUid && sessionValue.status === 'paired' && !sessionValue.revokedAt;
  pairButton.textContent = connected ? (sessionValue.companionOnline ? 'Telefoon verbonden' : 'Telefoon gekoppeld') : 'Mobiel verbinden';
  pairButton.classList.toggle('is-connected', connected);
  $('companionDisconnect').disabled = !sessionId;
  renderInlinePairing();
}

function showDialogMessage(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('is-error', isError);
  status.classList.toggle('is-success', !isError);
}

const companionRouteChoices=createCompanionRouteChoices();

function currentSnapshot() {
  const ride = window.vrideCompanionGetSnapshot?.();
  if (!ride) return null;
  const choices = companionRouteChoices.describe(ride.junction);
  return {
    v: 1,
    phase: ride.phase,
    updatedAt: Date.now(),
    elapsedSeconds: $1(ride.elapsedSeconds),
    distanceMeters: $1(ride.distanceMeters),
    speedKph: Math.max(0, Math.min(250, Number(ride.speedKph) || 0)),
    powerW: Math.max(-2000, Math.min(20000, Number(ride.powerW) || 0)),
    heartRateBpm: Math.max(0, Math.min(255, $1(ride.heartRateBpm))),
    cadenceRpm: Math.max(0, Math.min(300, Number(ride.cadenceRpm) || 0)),
    routeName: String(ride.routeName || 'vRide').slice(0, 120),
    junctionId: String(ride.junction?.id || '').slice(0, 120),
    junctionName: String(ride.junction?.name || '').slice(0, 120),
    junctionDistanceMeters: Math.max(0, Math.min(1_000_000, Number(ride.junction?.distanceMeters) || 0)),
    leftLabel: choices.left,
    straightLabel: choices.straight,
    rightLabel: choices.right,
    ...(typeof ride.cameraView === 'string' && typeof ride.infoVisible === 'boolean'
      ? { cameraView: ride.cameraView, infoVisible: ride.infoVisible } : {}),
    canStart: ride.phase === 'ready'
  };
}

async function publishSnapshot() {
  if (!sessionId || sessionValue?.status !== 'paired' || sessionValue?.revokedAt) return;
  const id = sessionId;
  const snapshot = currentSnapshot();
  if (!snapshot) return;
  const legacySnapshot = { ...snapshot };
  delete legacySnapshot.cameraView;
  delete legacySnapshot.infoVisible;
  const destination = ref(database, `companionSessions/${id}/snapshot`);
  try {
    if (Date.now() < viewSchemaRetryAt) await set(destination, legacySnapshot);
    else {
      try { await set(destination, snapshot); }
      catch (error) {
        // Preserve existing controls while older RTDB rules are still deployed.
        if (!('cameraView' in snapshot) || !/permission.denied/i.test(String(error?.code || error?.message))) throw error;
        await set(destination, legacySnapshot);
        viewSchemaRetryAt = Date.now() + 60_000;
      }
    }
    if (sessionId !== id) return;
    lastPublishedAt = Date.now(); publishError = ''; renderInlinePairing();
  } catch {
    if (sessionId !== id) return;
    publishError = 'Ritgegevens konden niet worden bijgewerkt.';
    renderInlinePairing();
    if (dialog.open) showDialogMessage('Firebase heeft de ritgegevens niet bijgewerkt. Controleer de verbinding en de Realtime Database-regels.', true);
  }
}

function setConnectedUi(value) {
  sessionValue = value;
  updateButton();
  if (!dialog.open) return;
  const paired = value?.status === 'paired' && !!value.companionUid;
  const expired = !value || Number(value.expiresAt) <= Date.now() || (value.status === 'pending' && Number(value.pairExpiresAt) <= Date.now());
  qrPanel.hidden = paired || expired || !dialog.dataset.qr;
  if (paired) showDialogMessage(publishError ? 'Ritgegevens konden niet worden bijgewerkt. Controleer Firebase.' :
    value.companionOnline && lastPublishedAt ? 'Je telefoon is gekoppeld en ontvangt live gegevens.' : 'Je telefoon is gekoppeld. Open de mobiele pagina om verbinding te maken.');
  else if (expired) showDialogMessage('Deze QR-code is verlopen. Maak een nieuwe code aan.', true);
  else showDialogMessage('Scan de QR-code met de camera van je telefoon. De code werkt 90 seconden.');
}

async function attachSession(id, qrDataUrl = '') {
  const user = auth.currentUser;
  if (!user) throw new Error('Meld je met Google aan om een telefoon te koppelen.');
  const base = `companionSessions/${id}`;
  const root = ref(database, base);
  const initial = await get(root);
  if (!initial.exists()) throw new Error('De mobiele sessie is niet meer beschikbaar. Maak een nieuwe QR-code.');
  const firstValue = initial.val();
  if (firstValue.controllerUid !== user.uid) throw new Error('Deze mobiele sessie hoort bij een ander browserprofiel. Maak een nieuwe QR-code.');
  if (firstValue.revokedAt || Number(firstValue.expiresAt) <= Date.now()) throw new Error('Deze mobiele sessie is beëindigd. Maak een nieuwe QR-code.');
  sessionId = id;
  localStorage.setItem(SESSION_KEY, id);
  validator = createCommandValidator(Number(firstValue.ack?.sequence) || 0);
  sessionValue = firstValue;
  if (qrDataUrl) {
    $('companionQr').src = qrDataUrl;
    dialog.dataset.qr = qrDataUrl;
  }
  const sessionRef = ref(database, base);
  const commandRef = ref(database, `${base}/command`);
  const controllerOnlineRef = ref(database, `${base}/controllerOnline`);
  const companionOnlineRef = ref(database, `${base}/companionOnline`);
  unsubs.push(onValue(sessionRef, snapshot => {
    if (!snapshot.exists()) {
      void clearSessionReservation(auth.currentUser, id).catch(() => {});
      closeSessionUi(); return;
    }
    const value = snapshot.val();
    if (value.revokedAt || Number(value.expiresAt) <= Date.now()) {
      void clearSessionReservation(auth.currentUser, id).catch(() => {});
      closeSessionUi(); return;
    }
    setConnectedUi(value);
  }, error => {
    if (sessionId === id && isPermissionDenied(error)) {
      void clearSessionReservation(auth.currentUser, id).catch(() => {});
      closeSessionUi();
      return;
    }
    showDialogMessage('Geen toegang tot de mobiele sessie. Controleer de Firebase-regels.', true);
  }));
  unsubs.push(onValue(ref(database, '.info/connected'), async snapshot => {
    if (!snapshot.val() || sessionId !== id) return;
    try {
      await onDisconnect(controllerOnlineRef).set(false);
      await set(controllerOnlineRef, true);
      showDialogMessage(sessionValue?.companionUid ? 'Je telefoon is gekoppeld en ontvangt live gegevens.' : 'Wachten op het scannen van de QR-code.');
    } catch { showDialogMessage('De computer kan de Firebase-sessie niet openen. Controleer de Realtime Database-regels.', true); }
  }));
  unsubs.push(onValue(ref(database, `${base}/companionOnline`), snapshot => {
    if (sessionValue) setConnectedUi({ ...sessionValue, companionOnline: snapshot.val() === true });
  }));
  unsubs.push(onValue(ref(database, `${base}/claims`), async snapshot => {
    const pairToken = sessionValue?.pairToken;
    const claims = snapshot.val() || {};
    const companionUid = pairToken ? claims[pairToken] : null;
    if (!pairToken || typeof companionUid !== 'string' || !companionUid || sessionValue?.status !== 'pending' ||
        Number(sessionValue.pairExpiresAt) <= Date.now()) return;
    try {
      await update(root, { companionUid, status: 'paired', pairedAt: Date.now(), pairToken: null, claims: null });
    } catch { showDialogMessage('De telefoonclaim kon niet worden bevestigd. Controleer de Firebase-regels.', true); }
  }, () => showDialogMessage('De QR-codeclaim kon niet worden gelezen. Controleer de Firebase-regels.', true)));
  unsubs.push(onValue(commandRef, snapshot => { if (snapshot.exists()) void processCommand(snapshot.val()); }, () => showDialogMessage('Een telefoonopdracht kon niet worden gelezen.', true)));
  clearInterval(publishTimer);
  publishTimer = setInterval(publishSnapshot, 2000);
  await publishSnapshot();
  if (dialog.open) setConnectedUi(sessionValue);
}

function closeSessionUi() {
  for (const unsubscribe of unsubs.splice(0)) unsubscribe();
  clearInterval(publishTimer); publishTimer = null;
  sessionId = ''; sessionValue = null; validator = null;
  lastPublishedAt = 0; publishError = '';
  localStorage.removeItem(SESSION_KEY);
  dialog.dataset.qr = '';
  delete dialog.dataset.pairUrl;
  $('companionQr').removeAttribute('src');
  qrPanel.hidden = true;
  updateButton();
  if (dialog.open) showDialogMessage('De mobiele verbinding is beëindigd.');
}

async function processCommand(command) {
  if (!sessionId || !validator || commandInFlight || !command || typeof command !== 'object') return;
  commandInFlight = true;
  const id = sessionId;
  try {
    const snapshot = currentSnapshot();
    const route = snapshot?.junctionId ? {
      junctionId: snapshot.junctionId,
      directions: ['left', 'straight', 'right'].filter(direction => !!snapshot[`${direction}Label`])
    } : { junctionId: '', directions: [] };
    const valid = !!snapshot && validator(command, { phase: snapshot.phase, ...route });
    const result = valid ? executeCompanionCommand(command, {
      start: () => window.vrideCompanionStartRide?.(),
      togglePause: () => { const button = $('pauseRide'); if (button && !button.disabled) button.click(); },
      getPhase: () => currentSnapshot()?.phase,
      finish: save => window.vrideCompanionFinishRide?.(save),
      setCamera: view => window.vrideCompanionSetCamera?.(view),
      setVisibility: visible => window.vrideCompanionSetVisibility?.(visible),
      chooseDirection: (direction, junctionId) => {
        const result=companionRouteChoices.choose(direction,id=>window.vrideCompanionChooseDirection?.(id,junctionId));
        if(result==='page'){void publishSnapshot();return true;}
        return result;
      }
    }) : { accepted: false, message: 'Deze opdracht past niet meer bij de huidige rit.' };
    await set(ref(database, `companionSessions/${id}/command`), null);
    await set(ref(database, `companionSessions/${id}/ack`), {
      id: String(command.id || '').slice(0, 64), sequence: Number.isSafeInteger(command.sequence) ? command.sequence : 0,
      ...result, processedAt: Date.now()
    });
    if (sessionId === id) await publishSnapshot();
  } catch {
    showDialogMessage('Een telefoonopdracht kon niet worden uitgevoerd.', true);
  } finally { commandInFlight = false; }
}

async function startPairing() {
  await auth.authStateReady?.();
  if (!auth.currentUser) await signInWithGooglePopup();
  const user = auth.currentUser;
  if (!user) throw new Error('Meld je met Google aan en kies daarna opnieuw Mobiel verbinden.');
  const oldId = localStorage.getItem(SESSION_KEY);
  if (oldId) {
    try { await revokeSession(oldId); } catch { /* An expired prior session can be replaced. */ }
    closeSessionUi();
  }
  const now = Date.now();
  const newId = crypto.randomUUID();
  const pairToken = createPairToken();
  const expiresAt = now + SESSION_TTL_MS;
  const { expiredSessionId } = await reserveSession(user, newId, expiresAt, now);
  if (expiredSessionId && expiredSessionId !== newId) {
    await remove(ref(database, `companionSessions/${expiredSessionId}`)).catch(() => {});
  }
  const sessionRef = ref(database, `companionSessions/${newId}`);
  const pairExpiresAt = now + PAIR_TTL_MS;
  const pairUrl = companionPairUrl(location.origin, newId, pairToken);
  try {
    await set(sessionRef, { controllerUid: user.uid, pairToken, status: 'pending', createdAt: now,
      pairExpiresAt, expiresAt, controllerOnline: false, companionOnline: false });
    const qrDataUrl = await createQr(pairUrl);
    dialog.dataset.qr = qrDataUrl;
    dialog.dataset.pairUrl = pairUrl;
    $('companionQr').src = qrDataUrl;
    qrPanel.hidden = false;
    sessionId = newId;
    localStorage.setItem(SESSION_KEY, sessionId);
    await attachSession(sessionId, qrDataUrl);
  } catch (error) {
    await remove(sessionRef).catch(() => {});
    await clearSessionReservation(user, newId).catch(() => {});
    closeSessionUi();
    throw error;
  }
}

async function ensurePairing({ interactive = false } = {}) {
  if (pairingTask) return pairingTask;
  pairingTask = (async () => {
    await bootPromise;
    if (sessionId && sessionValue?.status === 'paired' && sessionValue.companionUid) return;
    if (sessionId && sessionValue?.status === 'pending' && Number(sessionValue.pairExpiresAt) > Date.now()) {
      if (!dialog.dataset.qr && sessionValue.pairToken) {
        const url = companionPairUrl(location.origin, sessionId, sessionValue.pairToken);
        dialog.dataset.qr = await createQr(url);
        dialog.dataset.pairUrl = url;
        $('companionQr').src = dialog.dataset.qr;
      }
      if (dialog.dataset.qr) { setConnectedUi(sessionValue); return; }
    }
    if (!interactive && !auth.currentUser) return;
    // Do not replace a paired session on another desktop when the setup opens.
    if (!sessionId && auth.currentUser) {
      const reservation = await get(ref(database, `companionControllers/${auth.currentUser.uid}`));
      const reservedId = reservation.val()?.sessionId;
      if (reservedId && Number(reservation.val()?.expiresAt) > Date.now()) {
        const value = await readDiscoverableSession(reservedId);
        const pendingExpired = value?.status === 'pending' && Number(value.pairExpiresAt) <= Date.now();
        if (value?.controllerUid === auth.currentUser.uid && !value.revokedAt && !pendingExpired && Number(value.expiresAt) > Date.now()) {
          throw new Error('Er is al een telefoonverbinding op een andere computer. Verbreek die daar eerst.');
        }
      }
    }
    await startPairing();
    setConnectedUi(sessionValue);
  })();
  inlineError = '';
  renderInlinePairing();
  try { await pairingTask; }
  catch (error) {
    inlineError = error?.message || 'De mobiele verbinding kon niet worden gemaakt. Probeer opnieuw.';
    if (dialog.open) showDialogMessage(inlineError, true);
  } finally { pairingTask = null; renderInlinePairing(); }
}

pairButton.addEventListener('click', async () => {
  if (!dialog.open) dialog.showModal();
  showDialogMessage('QR-code voorbereiden…');
  await ensurePairing({ interactive: true });
});
$('companionRenewQr').addEventListener('click', () => void ensurePairing({ interactive: true }));
for (const host of inlineHosts) host.querySelector('[data-companion-inline-action]').addEventListener('click', () => {
  if (sessionValue?.status === 'paired' || (sessionValue?.status === 'pending' && dialog.dataset.qr && Number(sessionValue.pairExpiresAt) > Date.now())) pairButton.click();
  else void ensurePairing({ interactive: true });
});

$('companionDisconnect').addEventListener('click', async () => {
  if (!sessionId) { closeSessionUi(); return; }
  try { await revokeSession(sessionId); closeSessionUi(); }
  catch (error) { showDialogMessage(error?.message || 'De telefoon kon niet worden losgekoppeld.', true); }
});
$('companionCopyLink').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(dialog.dataset.pairUrl || '');
    showDialogMessage('Mobiele link gekopieerd. Open deze op je telefoon binnen 90 seconden.');
  } catch { showDialogMessage('De link kon niet worden gekopieerd. Scan de QR-code met je telefoon.', true); }
});
$('companionDialogClose').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { dialog.dataset.qr = dialog.dataset.qr || ''; });

window.vrideCompanionRevoke = async () => {
  if (!sessionId) return;
  try { await revokeSession(sessionId); } catch { /* Expiry and revoked sessions are already inaccessible. */ }
  closeSessionUi();
};

window.vrideCompanionRideFinished = () => {
  const finishedSession = sessionId;
  if (!finishedSession) return;
  // Give the phone time to receive the final state and any end-command ack.
  void publishSnapshot();
  setTimeout(() => { if (sessionId === finishedSession) void window.vrideCompanionRevoke(); }, 20_000);
};

async function restoreSession() {
  const existing = localStorage.getItem(SESSION_KEY);
  if (!existing) { updateButton(); return; }
  try {
    if (!auth.currentUser) { updateButton(); return; }
    await attachSession(existing);
  } catch (error) {
    localStorage.removeItem(SESSION_KEY);
    updateButton();
    if (dialog.open) showDialogMessage(error?.message || 'Maak een nieuwe mobiele koppeling.', true);
  }
}

bootPromise = (async () => {
  await completeRedirectSignIn();
  await auth.authStateReady?.();
  await restoreSession();
})().catch(() => {
  showDialogMessage('Google-aanmelding of Firebase kon niet worden gestart. Controleer je verbinding en probeer opnieuw.', true);
  updateButton();
});

const hostVisible = host => {
  const dialogHost = host.closest('dialog');
  return dialogHost ? dialogHost.open : !host.closest('#pedalStartPrompt')?.hidden;
};
const visibleHosts = new Map();
function syncInlineVisibility() {
  for (const host of inlineHosts) {
    const visible = hostVisible(host), wasVisible = visibleHosts.get(host);
    visibleHosts.set(host, visible);
    if (visible && !wasVisible) void bootPromise.then(() => {
      renderInlinePairing();
      if (hostVisible(host) && auth.currentUser) void ensurePairing();
    });
  }
}
const visibilityObserver = new MutationObserver(syncInlineVisibility);
for (const element of [$('indoorRideSetupDialog'), $('pedalStartPrompt')]) {
  if (element) visibilityObserver.observe(element, { attributes: true, attributeFilter: ['open', 'hidden'] });
}
syncInlineVisibility();
// Restored pending sessions also need an expiry update, even after a reload.
pairTimer = setInterval(() => {
  if (sessionValue?.status === 'paired') renderInlinePairing();
  if (sessionValue?.status === 'pending' && Number(sessionValue.pairExpiresAt) <= Date.now()) {
    if (!qrPanel.hidden) {
      qrPanel.hidden = true;
      if (dialog.open) showDialogMessage('De QR-code is verlopen. Maak een nieuwe code aan.', true);
    }
    renderInlinePairing();
  }
}, 1000);
onAuthStateChanged(auth, user => {
  if (!user && sessionId) closeSessionUi();
  renderInlinePairing();
  if (user && inlineHosts.some(hostVisible)) void ensurePairing();
});

if (!dialog.open) pairButton.setAttribute('aria-expanded', 'false');
