(() => {
  const $ = (id) => document.getElementById(id);
  const directionNames = { left: 'Links', straight: 'Rechtdoor', right: 'Rechts' };
  const announcement = $('announcement');
  const duration = $('duration');
  const rideState = $('rideState');
  const pauseButton = $('pauseButton');
  const resumeButton = $('resumeButton');
  const endButton = $('endButton');
  const restartButton = $('restartButton');
  const endDialog = $('endDialog');
  const featureDialog = $('featureDialog');
  const featureTitle = $('featureDialogTitle');
  const featureText = $('featureDialogText');
  const wakeButton = $('wakeButton');
  const wakeLabel = $('wakeLabel');
  const networkState = document.querySelector('.network-state');
  const networkLabel = $('networkLabel');
  const networkDot = $('networkDot');

  const initialDuration = 42 * 60 + 18;
  let durationSeconds = initialDuration;
  let phase = 'riding';
  let selectedDirection = 'straight';
  let wakeLock = null;
  let wantsWakeLock = false;

  function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    return [hours, minutes, remainder].map(value => String(value).padStart(2, '0')).join(':');
  }

  function setPhase(nextPhase) {
    phase = nextPhase;
    const active = phase === 'riding';
    const paused = phase === 'paused';
    rideState.classList.toggle('is-paused', paused);
    rideState.classList.toggle('is-ended', phase === 'ended');
    rideState.innerHTML = `<span class="state-dot" aria-hidden="true"></span>${active ? 'RIJDT' : paused ? 'PAUZE' : 'VOORBEELD GESTOPT'}`;
    pauseButton.disabled = !active;
    resumeButton.disabled = active || phase === 'ended';
    endButton.disabled = phase === 'ended';
    restartButton.hidden = phase !== 'ended';
    announcement.textContent = active ? 'De voorbeeldrit rijdt.' : paused ? 'De voorbeeldrit is gepauzeerd.' : 'De voorbeeldrit is beëindigd. Er is niets opgeslagen.';
  }

  pauseButton.addEventListener('click', () => setPhase('paused'));
  resumeButton.addEventListener('click', () => setPhase('riding'));
  endButton.addEventListener('click', () => endDialog.showModal());
  $('confirmEndButton').addEventListener('click', (event) => {
    event.preventDefault();
    endDialog.close('end');
    setPhase('ended');
    wantsWakeLock = false;
    releaseWakeLock();
  });
  restartButton.addEventListener('click', () => {
    durationSeconds = initialDuration;
    duration.textContent = formatDuration(durationSeconds);
    setPhase('riding');
  });

  document.querySelectorAll('.direction-button').forEach(button => {
    button.addEventListener('click', () => {
      selectedDirection = button.dataset.direction;
      document.querySelectorAll('.direction-button').forEach(option => {
        const selected = option === button;
        option.classList.toggle('is-selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      });
      const direction = directionNames[selectedDirection];
      $('directionAnnouncement').textContent = `${direction} is geselecteerd in deze demo.`;
      announcement.textContent = `Routekeuze: ${direction}. Dit verandert alleen de voorbeeldweergave.`;
    });
  });

  document.querySelectorAll('.utility-button').forEach(button => {
    button.addEventListener('click', () => {
      const feature = button.dataset.feature;
      featureTitle.textContent = `${feature} komt in een volgende fase`;
      featureText.textContent = `${feature} is nog niet aangesloten op een vRide-rit. Deze demopagina verandert alleen de lokale voorbeeldweergave.`;
      featureDialog.showModal();
    });
  });

  function updateNetworkState() {
    const online = navigator.onLine !== false;
    networkState.classList.toggle('is-offline', !online);
    networkLabel.textContent = online ? 'Browser online' : 'Browser offline';
    networkDot.setAttribute('aria-label', online ? 'Browser online' : 'Browser offline');
    announcement.textContent = online
      ? 'De browser is online. Er is geen desktoprit verbonden.'
      : 'De browser is offline. Er is geen desktoprit verbonden.';
  }
  window.addEventListener('online', updateNetworkState);
  window.addEventListener('offline', updateNetworkState);
  updateNetworkState();

  function updateWakeLabel(pressed, label) {
    wakeButton.setAttribute('aria-pressed', String(pressed));
    wakeLabel.textContent = label;
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    const current = wakeLock;
    wakeLock = null;
    try { await current.release(); } catch { /* A released sentinel can reject in older browsers. */ }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) {
      wantsWakeLock = false;
      updateWakeLabel(false, 'Scherm actief houden · niet ondersteund');
      announcement.textContent = 'Deze browser ondersteunt Scherm actief houden niet.';
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      updateWakeLabel(true, 'Scherm blijft actief');
      announcement.textContent = 'Scherm actief houden staat aan.';
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
        if (wantsWakeLock) updateWakeLabel(false, 'Scherm actief houden · niet beschikbaar');
      }, { once: true });
    } catch {
      wantsWakeLock = false;
      updateWakeLabel(false, 'Scherm actief houden · niet beschikbaar');
      announcement.textContent = 'Scherm actief houden kon niet worden ingeschakeld.';
    }
  }

  wakeButton.addEventListener('click', async () => {
    if (wantsWakeLock) {
      wantsWakeLock = false;
      await releaseWakeLock();
      updateWakeLabel(false, 'Scherm actief houden');
      announcement.textContent = 'Scherm actief houden staat uit.';
      return;
    }
    wantsWakeLock = true;
    await requestWakeLock();
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.hidden && wakeLock) {
      wantsWakeLock = false;
      await releaseWakeLock();
      updateWakeLabel(false, 'Scherm actief houden · tik om opnieuw in te schakelen');
    }
  });

  window.setInterval(() => {
    if (phase !== 'riding') return;
    durationSeconds += 1;
    duration.textContent = formatDuration(durationSeconds);
  }, 1000);
})();
