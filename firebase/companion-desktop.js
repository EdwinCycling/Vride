import { ref, get, set, update, remove, onValue, onDisconnect, runTransaction } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { auth, database, completeRedirectSignIn, signInWithGooglePopup, onAuthStateChanged } from './vride-firebase.js';
import { createCommandValidator } from './companion-protocol.mjs';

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

function createPairToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createQr(pairUrl) {
  const response = await fetch('/api/companion/qr', {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pairUrl }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.qrDataUrl !== 'string') throw new Error(result.error || 'De QR-code kon niet worden gemaakt.');
  return result.qrDataUrl;
}

async function reserveSession(user, sessionId, expiresAt, now) {
  const reference = ref(database, `companionControllers/${user.uid}`);
  let expiredSessionId = '';
  const current = await get(reference);
  let replaceableSessionId = '';
  if (current.exists()) {
    const currentValue = current.val();
    if (Number(currentValue?.expiresAt) <= now) {
      expiredSessionId = currentValue?.sessionId || '';
      replaceableSessionId = currentValue?.sessionId || '';
    } else if (currentValue?.sessionId) {
      const existingSession = await get(ref(database, `companionSessions/${currentValue.sessionId}`));
      const value = existingSession.val();
      if (!existingSession.exists() || value?.revokedAt || value?.status === 'revoked' || Number(value?.expiresAt) <= now) {
        expiredSessionId = currentValue.sessionId;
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
  const snapshot = await get(reference);
  if (snapshot.exists() && snapshot.val()?.controllerUid === user.uid && !snapshot.val()?.revokedAt) {
    await remove(reference);
  }
  await clearSessionReservation(user, id);
}

function updateButton() {
  const connected = !!sessionValue?.companionUid && sessionValue.status === 'paired' && !sessionValue.revokedAt;
  pairButton.textContent = connected ? 'Telefoon verbonden' : 'Mobiel verbinden';
  pairButton.classList.toggle('is-connected', connected);
  $('companionDisconnect').disabled = !sessionId;
}

function showDialogMessage(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('is-error', isError);
  status.classList.toggle('is-success', !isError);
}

function routeChoices(snapshot) {
  const result = { left: '', straight: '', right: '' };
  for (const choice of snapshot.junction?.choices || []) {
    if (Object.hasOwn(result, choice.direction)) result[choice.direction] = String(choice.label || choice.direction).slice(0, 120);
  }
  return result;
}

function currentSnapshot() {
  const ride = window.vrideCompanionGetSnapshot?.();
  if (!ride) return null;
  const choices = routeChoices(ride);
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
    canStart: ride.phase === 'ready'
  };
}

async function publishSnapshot() {
  if (!sessionId || sessionValue?.status !== 'paired' || sessionValue?.revokedAt) return;
  const snapshot = currentSnapshot();
  if (!snapshot) return;
  try { await set(ref(database, `companionSessions/${sessionId}/snapshot`), snapshot); }
  catch { showDialogMessage('Firebase heeft de ritgegevens niet bijgewerkt. Controleer de Realtime Database-regels.', true); }
}

function setConnectedUi(value) {
  sessionValue = value;
  updateButton();
  if (!dialog.open) return;
  const paired = value?.status === 'paired' && !!value.companionUid;
  const expired = !value || Number(value.expiresAt) <= Date.now() || (value.status === 'pending' && Number(value.pairExpiresAt) <= Date.now());
  qrPanel.hidden = paired || expired || !dialog.dataset.qr;
  if (paired) showDialogMessage(value.companionOnline ? 'Je telefoon is gekoppeld en ontvangt live gegevens.' : 'Je telefoon is gekoppeld. Open de mobiele pagina om verbinding te maken.');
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
  }, () => showDialogMessage('Geen toegang tot de mobiele sessie. Controleer de Firebase-regels.', true)));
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
  clearInterval(pairTimer); pairTimer = null;
  sessionId = ''; sessionValue = null; validator = null;
  localStorage.removeItem(SESSION_KEY);
  dialog.dataset.qr = '';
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
    let accepted = valid;
    let message = valid ? 'Bediening uitgevoerd.' : 'Deze opdracht past niet meer bij de huidige rit.';
    if (valid && command.type === 'direction') {
      accepted = !!window.vrideCompanionChooseDirection?.(command.direction, command.junctionId);
      if (!accepted) message = 'Dit routepunt is inmiddels voorbij. Kies bij het volgende punt.';
    }
    await set(ref(database, `companionSessions/${id}/command`), null);
    await set(ref(database, `companionSessions/${id}/ack`), {
      id: String(command.id || '').slice(0, 64), sequence: Number.isSafeInteger(command.sequence) ? command.sequence : 0,
      accepted, message, processedAt: Date.now()
    });
    if (!accepted || sessionId !== id) return;
    if (command.type === 'start') document.getElementById('startRide')?.click();
    else if (command.type === 'pause' || command.type === 'resume') document.getElementById('pauseRide')?.click();
    else if (command.type === 'end') window.vrideCompanionFinishRide?.(command.save);
  } catch {
    showDialogMessage('Een telefoonopdracht kon niet worden uitgevoerd.', true);
  } finally { commandInFlight = false; }
}

async function startPairing() {
  await auth.authStateReady?.();
  if (!auth.currentUser) await signInWithGooglePopup();
  const user = auth.currentUser;
  if (!user) throw new Error('Meld je met Google aan en kies daarna opnieuw Mobiel verbinden.');
  let oldId = localStorage.getItem(SESSION_KEY);
  if (!oldId) {
    const reserved = await get(ref(database, `companionControllers/${user.uid}`));
    oldId = reserved.val()?.sessionId || '';
  }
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
  const pairUrl = new URL('/remote', location.origin);
  pairUrl.hash = `pair=${newId}.${pairToken}`;
  try {
    await set(sessionRef, { controllerUid: user.uid, pairToken, status: 'pending', createdAt: now,
      pairExpiresAt, expiresAt, controllerOnline: false, companionOnline: false });
    const qrDataUrl = await createQr(pairUrl.toString());
    dialog.dataset.qr = qrDataUrl;
    dialog.dataset.pairUrl = pairUrl.toString();
    $('companionQr').src = qrDataUrl;
    qrPanel.hidden = false;
    sessionId = newId;
    localStorage.setItem(SESSION_KEY, sessionId);
    await attachSession(sessionId, qrDataUrl);
  } catch (error) {
    await remove(sessionRef).catch(() => {});
    await clearSessionReservation(user, newId).catch(() => {});
    throw error;
  }
  if (!dialog.open) dialog.showModal();
  clearInterval(pairTimer);
  pairTimer = setInterval(() => {
    if (!sessionValue?.companionUid && Number(sessionValue?.pairExpiresAt) <= Date.now()) {
      qrPanel.hidden = true;
      showDialogMessage('De QR-code is verlopen. Maak een nieuwe code aan.', true);
      clearInterval(pairTimer);
    }
  }, 1000);
}

pairButton.addEventListener('click', async () => {
  if (!dialog.open) dialog.showModal();
  if (!auth.currentUser) showDialogMessage('Firebase start op…');
  if (sessionId && sessionValue?.status === 'paired' && sessionValue.companionUid) { setConnectedUi(sessionValue); return; }
  if (sessionId && sessionValue?.status === 'pending' && Number(sessionValue.pairExpiresAt) > Date.now() && dialog.dataset.qr) {
    setConnectedUi(sessionValue); return;
  }
  showDialogMessage('QR-code voorbereiden…');
  try {
    await bootPromise;
    if (sessionId && sessionValue?.status === 'paired' && sessionValue.companionUid) { setConnectedUi(sessionValue); return; }
    if (sessionId && sessionValue?.status === 'pending' && Number(sessionValue.pairExpiresAt) > Date.now() && dialog.dataset.qr) {
      setConnectedUi(sessionValue); return;
    }
    await startPairing();
  } catch (error) {
    showDialogMessage(error?.message || 'De mobiele verbinding kon niet worden gemaakt.', true);
  }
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

onAuthStateChanged(auth, user => { if (!user && sessionId) closeSessionUi(); });

if (!dialog.open) pairButton.setAttribute('aria-expanded', 'false');
