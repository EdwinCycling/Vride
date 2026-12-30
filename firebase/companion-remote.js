import { ref, get, set, remove, onValue, onDisconnect } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { auth, database, completeRedirectSignIn, signInWithGooglePopup } from './vride-firebase.js?v=2';
import { CAMERA_VIEWS, cameraIndex, nextCamera, parseViewVoiceCommand, viewVoiceCommands, createRideVoiceControl } from '../assets/ride-view-controls.mjs';

const $ = id => document.getElementById(id);
const connectionState = $('connectionState');
const connectionLabel = $('connectionLabel');
const connectionMessage = $('connectionMessage');
const announcement = $('announcement');
const SESSION_KEY = 'vride-companion-mobile-session';
const PENDING_PAIR_KEY = 'vride-companion-pending-pair';
const sequenceKey = id => `vride-companion-mobile-sequence:${id}`;
const formatter = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
let sessionId = '';
let value = null;
let snapshotValue = null;
let connected = false;
let stale = true;
let remoteOnlineRef = null;
let unsubs = [];
let sentSequence = 0;
let commandPending = null;
let commandBusy = false;
let wakeLock = null;
let wantsWakeLock = false;
let pairingBusy = false;

function announce(message) { announcement.textContent = message; }
function setConnection(state, label, message) {
  connectionState.dataset.state = state;
  connectionLabel.textContent = label;
  connectionMessage.textContent = message;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map(number => String(number).padStart(2, '0')).join(':');
}

function clearSession(message = 'Scan een nieuwe QR-code op de computer om te koppelen.') {
  for (const unsubscribe of unsubs.splice(0)) unsubscribe();
  if (remoteOnlineRef) set(remoteOnlineRef, false).catch(() => {});
  sessionId = ''; value = null; snapshotValue = null; connected = false; stale = true;
  localStorage.removeItem(SESSION_KEY);
  render();
  if (message) setConnection('offline', 'NIET VERBONDEN', message);
}

function isLive() {
  return navigator.onLine !== false && connected && !stale && !!value?.companionUid && value.status === 'paired' &&
    !value.revokedAt && value.controllerOnline === true && snapshotValue;
}

function render() {
  // Keep the sign-in and pairing messages visible while a QR claim is pending.
  if (!sessionId && sessionStorage.getItem(PENDING_PAIR_KEY)) return;
  const online = navigator.onLine !== false;
  const live = isLive();
  const phase = snapshotValue?.phase;
  $('networkState').classList.toggle('is-offline', !online || !connected);
  $('networkLabel').textContent = !online ? 'Geen internet' : connected ? 'Firebase verbonden' : 'Offline';
  $('routeName').textContent = snapshotValue?.routeName || 'WACHT OP COMPUTER';
  $('duration').textContent = formatDuration(snapshotValue?.elapsedSeconds);
  $('speed').textContent = snapshotValue ? formatter.format(snapshotValue.speedKph) : '—';
  $('power').textContent = snapshotValue ? String(Math.round(snapshotValue.powerW)) : '—';
  $('heartRate').textContent = snapshotValue?.heartRateBpm ? String(Math.round(snapshotValue.heartRateBpm)) : '—';
  $('cadence').textContent = snapshotValue?.cadenceRpm ? String(Math.round(snapshotValue.cadenceRpm)) : '—';
  $('distance').textContent = snapshotValue ? formatter.format(snapshotValue.distanceMeters / 1000) : '—';
  const phaseNames = { ready: 'KLAAR', riding: 'RIJDT', paused: 'PAUZE', ended: 'BEËINDIGD', setup: 'INSTELLEN' };
  const rideState = $('rideState');
  rideState.innerHTML = `<span class="state-dot" aria-hidden="true"></span>${phaseNames[phase] || 'WACHT'}`;
  rideState.classList.toggle('is-paused', phase === 'paused');
  rideState.classList.toggle('is-ended', phase === 'ended' || !live);
  $('rideProgress').style.width = phase === 'riding' ? '100%' : phase === 'paused' ? '65%' : '0%';

  if (!sessionId) {
    connectionState.dataset.state = 'offline';
    connectionLabel.textContent = 'NIET VERBONDEN';
  } else if (!online || (connected && !value?.controllerOnline)) {
    connectionState.dataset.state = 'offline';
    connectionLabel.textContent = 'COMPUTER OFFLINE';
  } else if (stale) {
    connectionState.dataset.state = 'stale';
    connectionLabel.textContent = 'OUDE GEGEVENS';
  } else if (live) {
    connectionState.dataset.state = 'connected';
    connectionLabel.textContent = 'LIVE VERBONDEN';
  } else {
    connectionState.dataset.state = 'connecting';
    connectionLabel.textContent = 'VERBINDEN';
  }

  if (!online) connectionMessage.textContent = 'Geen internetverbinding. De rit loopt op de computer door.';
  else if (!sessionId) connectionMessage.textContent = 'Scan de QR-code in vRide op de computer.';
  else if (value?.revokedAt || value?.status === 'revoked') connectionMessage.textContent = 'De computer heeft deze verbinding beëindigd. Scan een nieuwe QR-code.';
  else if (!value?.controllerOnline) connectionMessage.textContent = 'De computer is offline. De rit loopt daar door; bediening wordt hervat zodra de computer terug is.';
  else if (stale) connectionMessage.textContent = 'De ritgegevens zijn ouder dan vijf seconden. Bediening is tijdelijk uitgeschakeld.';
  else if (phase === 'ready') connectionMessage.textContent = snapshotValue?.canStart ? 'Computer klaar. Start de rit vanaf je telefoon of computer.' : 'Verbind eerst een trainer op de computer.';
  else if (phase === 'setup') connectionMessage.textContent = 'Verbind eerst een trainer en kies een route op de computer.';
  else if (phase === 'paused') connectionMessage.textContent = 'De rit is gepauzeerd. Je kunt deze vanaf je telefoon hervatten.';
  else if (phase === 'riding') connectionMessage.textContent = 'Je telefoon bedient de rit die op de computer draait.';
  else if (phase === 'ended') connectionMessage.textContent = 'De rit is beëindigd.';
  else connectionMessage.textContent = 'Wachten op de ritgegevens van de computer…';

  $('startButton').hidden = phase !== 'ready';
  $('startButton').disabled = !live || !snapshotValue?.canStart || commandBusy;
  $('pauseButton').disabled = !live || phase !== 'riding' || commandBusy;
  $('resumeButton').disabled = !live || phase !== 'paused' || commandBusy;
  $('endButton').disabled = !live || !['riding', 'paused'].includes(phase) || commandBusy;
  $('disconnectButton').disabled = !sessionId || !auth.currentUser;

  const junction = snapshotValue && live && phase === 'riding' && snapshotValue.junctionId;
  $('junctionPanel').hidden = !junction;
  if (junction) {
    $('junctionTitle').textContent = snapshotValue.junctionName || 'Kies de volgende weg';
    $('junctionDistance').textContent = String(Math.ceil(snapshotValue.junctionDistanceMeters));
    for (const button of document.querySelectorAll('.direction-button')) {
      const direction = button.dataset.direction;
      const label = snapshotValue[`${direction}Label`];
      button.hidden = !label;
      button.disabled = !label || commandBusy;
      button.querySelector('.direction-label').textContent = label || direction;
    }
    $('junctionAnnouncement').textContent = 'Je routekeuze wordt op de computer toegepast wanneer je dit kruispunt bereikt.';
  }
  renderViewControls();
}

function waitForAck(id, timeoutMs = 7000) {
  return new Promise(resolve => {
    const timeout = setTimeout(() => {
      if (commandPending?.id === id) commandPending = null;
      resolve(null);
    }, timeoutMs);
    commandPending = { id, resolve(result) { clearTimeout(timeout); commandPending = null; resolve(result); } };
  });
}

async function sendCommand(type, details = {}) {
  if (!isLive() || commandBusy) return false;
  const sequence = Math.max(sentSequence, Number(value?.ack?.sequence) || 0) + 1;
  sentSequence = sequence;
  localStorage.setItem(sequenceKey(sessionId), String(sequence));
  const command = { id: crypto.randomUUID(), sequence, sentAt: Date.now(), type, ...details };
  commandBusy = true; render(); announce('Bediening naar de computer verzenden…');
  const acknowledgement = waitForAck(command.id);
  try {
    await set(ref(database, `companionSessions/${sessionId}/command`), command);
    const result = await acknowledgement;
    if (!result) {
      connectionMessage.textContent = 'De computer heeft nog niet bevestigd. Controleer de verbinding voordat je opnieuw bedient.';
      announce('Geen bevestiging ontvangen.');
      return false;
    }
    connectionMessage.textContent = result.message || (result.accepted ? 'Bediening uitgevoerd.' : 'Bediening niet uitgevoerd.');
    announce(connectionMessage.textContent);
    render();
    return !!result.accepted;
  } catch {
    if (commandPending?.id === command.id) commandPending.resolve(null);
    connectionMessage.textContent = 'De opdracht kon niet worden verzonden. De rit op de computer loopt door.';
    announce(connectionMessage.textContent);
    return false;
  } finally { commandBusy = false; render(); }
}

function attachSession(id) {
  sessionId = id;
  localStorage.setItem(SESSION_KEY, id);
  sentSequence = Number(localStorage.getItem(sequenceKey(id))) || 0;
  const sessionRef = ref(database, `companionSessions/${id}`);
  remoteOnlineRef = ref(database, `companionSessions/${id}/companionOnline`);
  const initial = get(sessionRef).then(snapshot => {
    if (!snapshot.exists()) throw new Error('De QR-code is verlopen of verwijderd. Scan een nieuwe code.');
    const initialValue = snapshot.val();
    if (!initialValue.companionUid || initialValue.companionUid !== auth.currentUser?.uid || initialValue.status !== 'paired') {
      throw new Error('Deze telefoon hoort niet bij de gekoppelde sessie. Scan de QR-code op de computer opnieuw.');
    }
    if (initialValue.revokedAt || Number(initialValue.expiresAt) <= Date.now()) throw new Error('Deze verbinding is verlopen. Scan een nieuwe QR-code.');
    value = initialValue;
    snapshotValue = initialValue.snapshot || null;
    connected = true;
    stale = !snapshotValue || Date.now() - Number(snapshotValue.updatedAt) > 5000;
    render();
    unsubs.push(onValue(sessionRef, snapshot => {
      if (!snapshot.exists()) { clearSession('De verbinding met de computer is beëindigd. Scan een nieuwe QR-code.'); return; }
      value = snapshot.val();
      if (value.revokedAt || Number(value.expiresAt) <= Date.now()) { clearSession('De computer heeft deze verbinding beëindigd. Scan een nieuwe QR-code.'); return; }
      snapshotValue = value.snapshot || null;
      if (Number(value.ack?.sequence) > sentSequence) sentSequence = Number(value.ack.sequence);
      if (commandPending && value.ack?.id === commandPending.id) commandPending.resolve(value.ack);
      render();
    }, () => clearSession('Firebase heeft de verbinding gesloten. Controleer de regels en scan opnieuw.')));
    unsubs.push(onValue(ref(database, '.info/connected'), async snapshot => {
      if (!snapshot.val() || !sessionId) { connected = false; render(); return; }
      try {
        await onDisconnect(remoteOnlineRef).set(false);
        await set(remoteOnlineRef, true);
        connected = true; render();
      } catch { connected = false; render(); }
    }));
    unsubs.push(onValue(ref(database, `companionSessions/${id}/controllerOnline`), snapshot => {
      if (value) { value = { ...value, controllerOnline: snapshot.val() === true }; render(); }
    }));
  }).catch(error => { clearSession(''); setConnection('error', 'KOPPELING MISLUKT', error?.message || 'Scan een nieuwe QR-code op de computer.'); throw error; });
  return initial;
}

function takePairCode() {
  const params = new URLSearchParams(location.hash.slice(1));
  const fromUrl = params.get('pair');
  if (fromUrl) {
    sessionStorage.setItem(PENDING_PAIR_KEY, fromUrl);
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  const pair = sessionStorage.getItem(PENDING_PAIR_KEY) || '';
  const separator = pair.indexOf('.');
  const session = separator > 0 ? pair.slice(0, separator) : '';
  const token = separator > 0 ? pair.slice(separator + 1) : '';
  if (!pair) return null;
  if (!/^[a-f0-9-]{36}$/i.test(session) || !/^[A-Za-z0-9_-]{40,48}$/.test(token)) {
    sessionStorage.removeItem(PENDING_PAIR_KEY);
    throw new Error('De QR-code is onvolledig. Maak een nieuwe code op de computer.');
  }
  return { session, token };
}

async function waitForPairing(session, uid) {
  const sessionRef = ref(database, `companionSessions/${session}`);
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    try {
      const snapshot = await get(sessionRef);
      if (snapshot.exists()) {
        const current = snapshot.val();
        if (current.companionUid === uid && current.status === 'paired') return current;
        if (current.revokedAt || Number(current.expiresAt) <= Date.now() || Number(current.pairExpiresAt) <= Date.now()) {
          throw new Error('De QR-code is verlopen. Maak een nieuwe code op de computer.');
        }
      }
    } catch (error) {
      if (!String(error?.code || '').toLowerCase().includes('permission')) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  throw new Error('De computer heeft de QR-koppeling niet bevestigd. Controleer of de ritpagina open is en scan opnieuw.');
}

async function pairFromFragment() {
  const pairing = takePairCode();
  if (!pairing || pairingBusy) return null;
  await auth.authStateReady?.();
  if (!auth.currentUser) {
    setConnection('connecting', 'GOOGLE-AANMELDING', 'Meld aan met hetzelfde Google-account als op de computer.');
    $('googleSignInButton').hidden = false;
    return null;
  }
  pairingBusy = true;
  $('googleSignInButton').hidden = true;
  $('retryPairButton').hidden = true;
  setConnection('connecting', 'KOPPELEN…', 'Tijdelijke Firebase-verbinding maken…');
  try {
    const { session, token } = pairing;
    const uid = auth.currentUser.uid;
    await set(ref(database, 'companionSessions/' + session + '/claims/' + token), uid);
    setConnection('connecting', 'KOPPELEN…', 'De computer bevestigt de eenmalige QR-code…');
    await waitForPairing(session, uid);
    localStorage.setItem(SESSION_KEY, session);
    setConnection('connecting', 'KOPPELEN…', 'Verbinden met de rit op de computer…');
    await attachSession(session);
    sessionStorage.removeItem(PENDING_PAIR_KEY);
    return session;
  } catch (error) {
    const message = String(error?.code || '').toLowerCase().includes('permission')
      ? 'De QR-koppeling is geweigerd. Maak op de computer een nieuwe code en scan opnieuw.'
      : error?.message || 'Maak een nieuwe code op de computer.';
    setConnection('error', 'KOPPELING MISLUKT', message);
    $('retryPairButton').hidden = false;
    return null;
  } finally { pairingBusy = false; }
}

$('googleSignInButton').addEventListener('click', async () => {
  const button = $('googleSignInButton');
  button.disabled = true;
  try {
    await signInWithGooglePopup();
    await pairFromFragment();
  } catch (error) {
    const message = error?.code === 'auth/popup-blocked' || error?.code === 'auth/operation-not-supported-in-this-environment'
      ? 'Het aanmeldvenster is geblokkeerd. Open de QR-link in Chrome of Safari, of sta pop-ups toe voor vRide en probeer opnieuw.'
      : error?.code === 'auth/unauthorized-domain'
        ? 'Dit domein is niet toegestaan voor Google-aanmelding. Open de QR-link op vride-cycling.netlify.app.'
        : 'Google-aanmelding is niet afgerond. Probeer opnieuw of scan een nieuwe QR-code.';
    setConnection('error', 'AANMELDING NIET AFGEROND', message);
  } finally { button.disabled = false; }
});
$('retryPairButton').addEventListener('click', () => { void pairFromFragment(); });

$('startButton').addEventListener('click', () => sendCommand('start'));
$('pauseButton').addEventListener('click', () => sendCommand('pause'));
$('resumeButton').addEventListener('click', () => sendCommand('resume'));
$('endButton').addEventListener('click', () => $('endDialog').showModal());
$('cancelEndButton').addEventListener('click', () => $('endDialog').close());
$('endWithoutSaveButton').addEventListener('click', async () => {
  if (await sendCommand('end', { save: false })) $('endDialog').close();
});
$('endAndSaveButton').addEventListener('click', async () => {
  if (await sendCommand('end', { save: true })) $('endDialog').close();
});
document.querySelectorAll('.direction-button').forEach(button => button.addEventListener('click', () => {
  if (snapshotValue?.junctionId) sendCommand('direction', { direction: button.dataset.direction, junctionId: snapshotValue.junctionId });
}));
$('disconnectButton').addEventListener('click', async () => {
  const currentId = sessionId;
  try {
    await remove(ref(database, `companionSessions/${currentId}`));
    clearSession('Verbinding verbroken. Scan opnieuw wanneer je een telefoon wilt koppelen.');
  } catch (error) { connectionMessage.textContent = error?.message || 'De verbinding kon niet worden verbroken.'; }
});

function setWakeLabel(pressed, label) {
  $('wakeButton').setAttribute('aria-pressed', String(pressed));
  $('wakeLabel').textContent = label;
}
async function releaseWakeLock() {
  if (!wakeLock) return;
  const current = wakeLock; wakeLock = null;
  try { await current.release(); } catch { /* Older browsers may reject an already released lock. */ }
}
async function requestWakeLock() {
  if (!('wakeLock' in navigator)) { wantsWakeLock = false; setWakeLabel(false, 'Scherm actief houden · niet ondersteund'); return; }
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    setWakeLabel(true, 'Scherm blijft actief');
    wakeLock.addEventListener('release', () => { wakeLock = null; if (wantsWakeLock) setWakeLabel(false, 'Tik om opnieuw in te schakelen'); }, { once: true });
  } catch { wantsWakeLock = false; setWakeLabel(false, 'Scherm actief houden · niet beschikbaar'); }
}
$('wakeButton').addEventListener('click', async () => {
  if (wantsWakeLock) { wantsWakeLock = false; await releaseWakeLock(); setWakeLabel(false, 'Scherm actief houden'); return; }
  wantsWakeLock = true; await requestWakeLock();
});
document.addEventListener('visibilitychange', async () => {
  if (document.hidden && wakeLock) { wantsWakeLock = false; await releaseWakeLock(); setWakeLabel(false, 'Tik om opnieuw in te schakelen'); }
});
window.addEventListener('online', render);
window.addEventListener('offline', render);

setInterval(() => {
  stale = !snapshotValue || Date.now() - Number(snapshotValue.updatedAt) > 5000;
  render();
}, 1000);


const viewTabs = [...document.querySelectorAll('[data-remote-tab]')];
const viewPanels = [...document.querySelectorAll('[data-remote-panel]')];
const visibilityButtons = [...document.querySelectorAll('[data-visibility]')];
const cameraButtons = [];
function selectRemoteTab(index, focus = false) {
  const tab = viewTabs[index];
  if (!tab) return;
  for (const button of viewTabs) {
    const selected = button === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  for (const panel of viewPanels) panel.hidden = panel.dataset.remotePanel !== tab.dataset.remoteTab;
  if (focus) tab.focus();
}
viewTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectRemoteTab(index));
  tab.addEventListener('keydown', event => {
    const last = viewTabs.length - 1;
    const target = event.key === 'ArrowRight' ? (index + 1) % (last + 1) :
      event.key === 'ArrowLeft' ? (index + last) % (last + 1) :
      event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
    if (target !== null) { event.preventDefault(); selectRemoteTab(target, true); }
  });
});
function canControlView() {
  return !!isLive() && ['riding', 'paused'].includes(snapshotValue?.phase) &&
    cameraIndex(snapshotValue?.cameraView) >= 0 && typeof snapshotValue?.infoVisible === 'boolean';
}
function viewNotice(message) {
  $('remoteViewStatus').textContent = message;
  $('remoteViewStatus').hidden = false;
}
async function applyViewCommand(command) {
  if (!command || !canControlView() || commandBusy) return;
  if (command.type === 'next') command = { type: 'view', view: nextCamera(snapshotValue.cameraView) };
  viewNotice('Opdracht wordt verzonden…');
  const accepted = command.type === 'visibility'
    ? await sendCommand('visibility', { visible: command.visible })
    : await sendCommand('view', { cameraView: command.view });
  viewNotice(accepted ? 'Bediening uitgevoerd op de computer.' : 'Bediening niet bevestigd. Controleer de verbinding.');
}
for (const view of CAMERA_VIEWS) {
  const button = document.createElement('button');
  button.type = 'button'; button.dataset.view = view.id; button.textContent = view.nl; button.title = view.description;
  button.addEventListener('click', () => { void applyViewCommand({ type: 'view', view: view.id }); });
  $('remoteCameraChoices').append(button); cameraButtons.push(button);
}
for (const button of visibilityButtons) button.addEventListener('click', () => {
  void applyViewCommand({ type: 'visibility', visible: button.dataset.visibility === 'true' });
});
for (const command of viewVoiceCommands('nl')) {
  const item = document.createElement('li'); item.textContent = command; $('remoteVoiceCommands').append(item);
}
const voiceMessages = {
  off: 'Microfoon uit.', listening: 'Luistert naar commando’s.',
  unsupported: 'Spraakherkenning is niet beschikbaar in deze browser.',
  blocked: 'Microfoontoegang is geweigerd.', 'no-microphone': 'Geen microfoon beschikbaar.',
  error: 'Spraakherkenning kon niet starten.'
};
const remoteVoice = createRideVoiceControl({
  Recognition: window.SpeechRecognition || window.webkitSpeechRecognition,
  onState: state => {
    const listening = state === 'listening';
    $('remoteVoiceStatus').textContent = voiceMessages[state] || voiceMessages.error;
    $('remoteVoiceToggle').textContent = listening ? 'Stop spraakbediening' : 'Start spraakbediening';
    $('remoteVoiceToggle').setAttribute('aria-pressed', String(listening));
    $('voiceIndicator').hidden = !listening;
  },
  onCommand: heard => { const command = parseViewVoiceCommand(heard); if (command) void applyViewCommand(command); }
});
$('remoteVoiceToggle').addEventListener('click', () => remoteVoice.isListening() ? remoteVoice.stop() : remoteVoice.start());
function renderViewControls() {
  const available = canControlView();
  for (const button of visibilityButtons) {
    button.disabled = !available || commandBusy;
    button.setAttribute('aria-pressed', String(available && (button.dataset.visibility === 'true') === snapshotValue.infoVisible));
  }
  for (const button of cameraButtons) {
    button.disabled = !available || commandBusy;
    button.setAttribute('aria-pressed', String(available && button.dataset.view === snapshotValue.cameraView));
  }
  $('remoteVisibilityState').textContent = available ? (snapshotValue.infoVisible ? 'Vensters zijn zichtbaar.' : 'Vensters zijn verborgen.') :
    'Beschikbaar tijdens een verbonden rit met bijgewerkte computerbediening.';
  $('remoteCameraState').textContent = available ? 'Huidig beeld · ' + CAMERA_VIEWS[cameraIndex(snapshotValue.cameraView)].nl :
    'Beschikbaar tijdens een verbonden rit met bijgewerkte computerbediening.';
  $('remoteVoiceToggle').disabled = !remoteVoice.supported || !available;
  if (!available && remoteVoice.isListening()) remoteVoice.stop();
  if (!remoteVoice.supported) $('remoteVoiceStatus').textContent = voiceMessages.unsupported;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && remoteVoice.isListening()) remoteVoice.stop(); });
window.addEventListener('pagehide', () => { if (remoteVoice.isListening()) remoteVoice.stop(); });
renderViewControls();

async function boot() {
  setConnection('connecting', 'KOPPELEN…', 'Firebase wordt gestart…');
  try { await completeRedirectSignIn(); } catch { /* Offer explicit sign-in below. */ }
  await auth.authStateReady?.();
  if (takePairCode()) { await pairFromFragment(); return; }
  if (!auth.currentUser) {
    localStorage.removeItem(SESSION_KEY);
    setConnection('offline', 'NIET VERBONDEN', 'Scan de QR-code in vRide op de computer om met Google aan te melden en te koppelen.');
    return;
  }
  const savedSession = localStorage.getItem(SESSION_KEY);
  if (savedSession) {
    setConnection('connecting', 'KOPPELEN…', 'De eerdere koppeling herstellen…');
    await attachSession(savedSession);
  } else setConnection('offline', 'NIET VERBONDEN', 'Scan de QR-code in vRide op de computer.');
}
boot().catch(error => setConnection('error', 'KOPPELING MISLUKT', error?.message || 'Herlaad de pagina en scan opnieuw.'));
