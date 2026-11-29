import { formatLapTime } from './track-lap-engine.js';

const t = (message, variables) => window.ICSA_I18N?.t(message, variables) ?? message;

/** Mount the compact lap HUD. The route controller decides when it is visible. */
export function mountTrackLapHud() {
  let stylesheet = document.getElementById('trackLapStylesheet');
  if (!stylesheet) {
    stylesheet = document.createElement('link');
    stylesheet.id = 'trackLapStylesheet';
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/assets/track-lap.css';
    document.head.append(stylesheet);
  }

  const panel = document.createElement('aside');
  panel.id = 'trackLapHud';
  panel.setAttribute('aria-label', t('One kilometre track lap times'));
  panel.hidden = true;
  panel.innerHTML = `
    <header class="track-lap-head">
      <div><span class="track-lap-eyebrow">${t('1 KM TRACK')}</span><strong>${t('Lap times')}</strong></div>
      <span class="track-lap-state" id="trackLapState" hidden>${t('Paused')}</span>
    </header>
    <div class="track-lap-current">
      <span id="trackLapNumber">${t('Lap {number}', { number: 1 })}</span>
      <strong id="trackLapCurrentTime">0:00.0</strong>
    </div>
    <div class="track-lap-summary">
      <div><span>${t('Last lap')}</span><strong id="trackLapLast">—</strong></div>
      <div><span>${t('Best lap')}</span><strong id="trackLapBest">—</strong></div>
    </div>
    <div class="track-lap-history-wrap" id="trackLapHistoryWrap" hidden>
      <span class="track-lap-history-title">${t('Completed laps')}</span>
      <ol class="track-lap-history" id="trackLapHistory"></ol>
    </div>
    <span class="track-lap-sr-only" id="trackLapAnnouncement" role="status" aria-live="polite"></span>`;
  document.body.append(panel);

  const byId = id => panel.querySelector(`#${id}`);
  const number = byId('trackLapNumber');
  const current = byId('trackLapCurrentTime');
  const last = byId('trackLapLast');
  const best = byId('trackLapBest');
  const pauseState = byId('trackLapState');
  const historyWrap = byId('trackLapHistoryWrap');
  const history = byId('trackLapHistory');
  const announcement = byId('trackLapAnnouncement');

  function render(snapshot, { paused = false, completed = [] } = {}) {
    if (!snapshot) return;
    number.textContent = t('Lap {number}', { number: snapshot.currentLap });
    current.textContent = formatLapTime(snapshot.currentLapElapsedSeconds);
    last.textContent = snapshot.lastLapSeconds == null ? '—' : formatLapTime(snapshot.lastLapSeconds);
    best.textContent = snapshot.bestLapSeconds == null ? '—' : formatLapTime(snapshot.bestLapSeconds);
    pauseState.hidden = !paused;
    pauseState.textContent = t('Paused');

    const recent = snapshot.lapTimesSeconds.slice(-6).map((seconds, index, values) => ({
      lap: snapshot.completedLaps - values.length + index + 1,
      seconds
    })).reverse();
    history.replaceChildren(...recent.map(item => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      const time = document.createElement('strong');
      label.textContent = t('Lap {number}', { number: item.lap });
      time.textContent = formatLapTime(item.seconds);
      row.append(label, time);
      return row;
    }));
    historyWrap.hidden = recent.length === 0;

    if (completed.length) {
      const newest = completed[completed.length - 1];
      announcement.textContent = t('Lap {number} completed in {time}', {
        number: newest.lap,
        time: formatLapTime(newest.seconds)
      });
    }
  }

  document.addEventListener('icsa:languagechange', () => {
    panel.setAttribute('aria-label', t('One kilometre track lap times'));
  });

  return { panel, render };
}

/** Draw a local, tile-free diagram for the synthetic stadium oval. */
export function renderOneKmTrackPreview(container) {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.classList.add('track-route-preview');
  svg.setAttribute('viewBox', '0 0 320 160');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('Flat 1 km oval route preview'));

  const trackSurface = document.createElementNS(svgNs, 'rect');
  trackSurface.setAttribute('x', '17');
  trackSurface.setAttribute('y', '20');
  trackSurface.setAttribute('width', '286');
  trackSurface.setAttribute('height', '120');
  trackSurface.setAttribute('rx', '60');
  trackSurface.setAttribute('fill', '#9b4439');
  svg.append(trackSurface);

  const infield = document.createElementNS(svgNs, 'rect');
  infield.setAttribute('x', '57');
  infield.setAttribute('y', '60');
  infield.setAttribute('width', '206');
  infield.setAttribute('height', '40');
  infield.setAttribute('rx', '20');
  infield.setAttribute('fill', '#7d9f56');
  svg.append(infield);

  for (let boundary = 0; boundary <= 7; boundary++) {
    const line = document.createElementNS(svgNs, 'rect');
    const inset = 17 + boundary * 5;
    const height = 120 - boundary * 10;
    line.setAttribute('x', String(inset));
    line.setAttribute('y', String(20 + boundary * 5));
    line.setAttribute('width', String(320 - inset * 2));
    line.setAttribute('height', String(height));
    line.setAttribute('rx', String(height / 2));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', boundary === 0 || boundary === 7 ? '#fff0d9' : '#f0dfc5');
    line.setAttribute('stroke-width', boundary === 0 || boundary === 7 ? '1.8' : '1.35');
    svg.append(line);
  }

  const finish = document.createElementNS(svgNs, 'line');
  finish.setAttribute('x1', '77');
  finish.setAttribute('x2', '77');
  finish.setAttribute('y1', '104');
  finish.setAttribute('y2', '141');
  finish.setAttribute('stroke', '#fff9eb');
  finish.setAttribute('stroke-width', '3');
  svg.append(finish);

  container.replaceChildren(svg);
}
