import { clampGraphicsDetail } from './graphics-settings.js?v=1';

const WINDOW_MS = 6000;
const TARGET_FPS = 30;
const RAISE_FPS = 36;
const STEP = 5;

export function autoGraphicsDetailCopy(language = 'en') {
  const copy = {
    en: { label: 'Automatic graphics detail', help: 'Gradually adjusts detail during rides to target 30 FPS. FPS and detail are always shown while enabled.' },
    nl: { label: 'Automatisch grafisch detail', help: 'Past het detail tijdens de rit geleidelijk aan om 30 FPS te halen. FPS en detail blijven zichtbaar als dit aan staat.' },
    de: { label: 'Automatische Grafikdetails', help: 'Passt die Details während der Fahrt schrittweise an, um 30 FPS zu erreichen. FPS und Detailgrad bleiben sichtbar, solange die Funktion aktiv ist.' }
  };
  return copy[String(language).split('-')[0]] || copy.en;
}

// Measure frames over elapsed time. A hidden tab or a long suspension starts a new window.
export function createAutoGraphicsDetail() {
  let samples = [], first = 0, lastCheck = null, healthyChecks = 0, lowChecks = 0, averageFps = null, lastCanAdjust = null, skipNext = false;

  function reset() {
    samples = []; first = 0; lastCheck = null; healthyChecks = 0; lowChecks = 0; averageFps = null; lastCanAdjust = null; skipNext = false;
  }

  function sample({ now, deltaMs, detail, active, canAdjust }) {
    const current = clampGraphicsDetail(detail);
    if (!active || !Number.isFinite(now) || !Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 1000) {
      reset();
      return { averageFps: null, detail: current, changed: false };
    }
    if (lastCanAdjust !== null && lastCanAdjust !== canAdjust) reset();
    lastCanAdjust = canAdjust;
    if (skipNext) {
      skipNext = false;
      return { averageFps, detail: current, changed: false };
    }
    samples.push({ end: now, duration: deltaMs });
    while (first < samples.length && samples[first].end <= now - WINDOW_MS) first++;
    if (first > 256 && first * 2 > samples.length) {
      samples = samples.slice(first); first = 0;
    }
    // Include only the portion of the oldest frame inside the time window.
    const oldest = samples[first];
    const start = Math.max(now - WINDOW_MS, oldest.end - oldest.duration);
    const elapsed = now - start;
    if (elapsed < 500) return { averageFps, detail: current, changed: false };
    averageFps = (samples.length - first) * 1000 / elapsed;
    if (elapsed < WINDOW_MS - 1) return { averageFps, detail: current, changed: false };
    if (!canAdjust) {
      lastCheck = null; healthyChecks = 0; lowChecks = 0;
      return { averageFps, detail: current, changed: false };
    }
    if (lastCheck === null) lastCheck = now - WINDOW_MS;
    if (now - lastCheck < WINDOW_MS) return { averageFps, detail: current, changed: false };
    lastCheck = now;
    let next = current;
    const stableFps = Math.round(averageFps * 10) / 10;
    if (stableFps < TARGET_FPS) {
      healthyChecks = 0;
      lowChecks++;
      if (lowChecks >= 2) next = Math.max(0, current - STEP);
    } else if (stableFps >= RAISE_FPS) {
      lowChecks = 0;
      healthyChecks++;
      if (healthyChecks >= 2) { next = Math.min(100, current + STEP); healthyChecks = 0; }
    } else {
      healthyChecks = 0; lowChecks = 0;
    }
    if (next !== current) {
      // Discard the old profile's frames, including the cost of switching profiles.
      reset();
      lastCheck = now;
      lowChecks = next < current ? 2 : 0;
      skipNext = true;
    }
    return { averageFps, detail: next, changed: next !== current };
  }

  return { sample, reset };
}
