/** Cool-down timing uses a monotonic clock and fresh trainer measurements. */
export const COOLDOWN_GRADE = 1;
export const COOLDOWN_NO_POWER_MS = 10000;
const POWER_FRESH_MS = 2600;
const MAX_OBSERVATION_GAP_MS = 3000;

export function createRideCooldown() {
  let state = null;
  const snapshot = () => state ? { ...state } : null;
  return Object.freeze({
    get active() { return state !== null; },
    start({ now, reason = 'manual', save = true } = {}) {
      if (state || !Number.isFinite(now)) return false;
      state = { startedAt: now, lastTick: now, observedSince: now, noPowerSince: now,
        lastPositiveAt: null, suspended: false, reason, save: !!save, remaining: 10, complete: false,
        powerFresh: false };
      return true;
    },
    update({ now, power, measuredAt, connected = false, visible = true } = {}) {
      if (!state || !Number.isFinite(now)) return null;
      if (!visible) {
        state.suspended = true;
        state.lastTick = now;
        return snapshot();
      }
      // A suspended tab cannot prove ten consecutive seconds without power.
      if (state.suspended || now < state.lastTick || now - state.lastTick > MAX_OBSERVATION_GAP_MS) {
        state.observedSince = now;
        state.noPowerSince = now;
        state.lastPositiveAt = null;
        state.suspended = false;
      }
      state.lastTick = now;
      const fresh = connected && Number.isFinite(power) && Number.isFinite(measuredAt) &&
        measuredAt <= now && now - measuredAt <= POWER_FRESH_MS &&
        measuredAt >= state.observedSince - POWER_FRESH_MS;
      state.powerFresh = !!fresh;
      if (fresh && power > 0) {
        state.lastPositiveAt = Math.max(state.observedSince, measuredAt);
        state.noPowerSince = null;
        state.remaining = 10;
        state.complete = false;
      } else {
        if (state.noPowerSince === null) {
          const last = fresh ? measuredAt : state.lastPositiveAt;
          state.noPowerSince = Math.max(state.observedSince, Math.min(now, Number.isFinite(last) ? last : now));
        }
        const left = Math.max(0, COOLDOWN_NO_POWER_MS - (now - state.noPowerSince));
        state.remaining = Math.ceil(left / 1000);
        state.complete = left === 0;
      }
      return snapshot();
    },
    get: snapshot,
    stop() {
      const result = snapshot();
      state = null;
      return result;
    }
  });
}

/** Freeze the performance summary at the end of the measured ride. */
export function cooldownSummary(activity, samples = []) {
  const values = samples.map(s => s?.power).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  return {
    durationSeconds: Number.isFinite(activity?.durationSeconds) ? Math.max(0, activity.durationSeconds) : 0,
    distanceMeters: Number.isFinite(activity?.distanceMeters) ? Math.max(0, activity.distanceMeters) : 0,
    ascentMeters: Number.isFinite(activity?.ascentMeters) ? Math.max(0, activity.ascentMeters) : 0,
    averagePower: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  };
}

export function cooldownDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60, rest = total % 60;
  const pad = n => String(n).padStart(2, '0');
  return (hours ? hours + ':' + pad(minutes) : String(minutes)) + ':' + pad(rest);
}

export function cooldownCopy(language = 'en') {
  const copy = {
    nl: { title:'Uitrijden', eyebrow:'Rit afgerond', finish:'Finish bereikt', manual:'Rit gestopt',
      intro:'Rijd rustig uit op 1% helling. Je ritprestaties zijn vastgelegd.',
      duration:'Rijtijd', distance:'Afstand', ascent:'Klimmeters', average:'Gem. vermogen',
      live:'Nu aan het uitrijden', power:'Vermogen', cadence:'Cadans', grade:'Trainerhelling',
      requested:'1% gevraagd', controlled:'1% ingesteld', unsupported:'1% gevraagd · trainer niet bestuurbaar',
      stop:'Uitrijden stoppen', pedaling:'Je trapt nog. Stop handmatig of rij verder uit.',
      countdown:'Zonder vermogen wordt de rit automatisch afgesloten.',
      seconds:'seconden tot afsluiten', uploaded:'Gesynchroniseerd met Strava.',
      uploading:'Upload naar Strava bezig…', processing:'Strava verwerkt de rit. Controleer de status opnieuw.',
      check:'Controleer Strava', upload:'Synchroniseer met Strava', failed:'Strava-synchronisatie mislukt.' },
    en: { title:'Cool down', eyebrow:'Ride completed', finish:'Finish reached', manual:'Ride stopped',
      intro:'Cool down on a 1% gradient. Your ride performance has been recorded.',
      duration:'Ride time', distance:'Distance', ascent:'Elevation gain', average:'Avg. power',
      live:'Live cool-down metrics', power:'Power', cadence:'Cadence', grade:'Trainer grade',
      requested:'1% requested', controlled:'1% set', unsupported:'1% requested · trainer not controllable',
      stop:'Stop cool-down', pedaling:'You are still pedaling. Stop manually or keep cooling down.',
      countdown:'The ride will close automatically when there is no power.',
      seconds:'seconds until finish', uploaded:'Synced to Strava.',
      uploading:'Uploading to Strava…', processing:'Strava is processing the ride. Check its status again.',
      check:'Check Strava', upload:'Sync to Strava', failed:'Strava sync failed.' },
    de: { title:'Ausrollen', eyebrow:'Fahrt abgeschlossen', finish:'Ziel erreicht', manual:'Fahrt gestoppt',
      intro:'Rolle bei 1% Steigung aus. Deine Fahrtdaten sind festgehalten.',
      duration:'Fahrzeit', distance:'Distanz', ascent:'Höhenmeter', average:'Ø Leistung',
      live:'Aktuelle Ausrollwerte', power:'Leistung', cadence:'Trittfrequenz', grade:'Trainersteigung',
      requested:'1% angefordert', controlled:'1% eingestellt', unsupported:'1% angefordert · Trainer nicht steuerbar',
      stop:'Ausrollen beenden', pedaling:'Du trittst noch. Beende manuell oder rolle weiter aus.',
      countdown:'Ohne Leistung wird die Fahrt automatisch beendet.',
      seconds:'Sekunden bis zum Ende', uploaded:'Mit Strava synchronisiert.',
      uploading:'Upload zu Strava läuft…', processing:'Strava verarbeitet die Fahrt. Status erneut prüfen.',
      check:'Strava prüfen', upload:'Mit Strava synchronisieren', failed:'Strava-Synchronisierung fehlgeschlagen.' }
  };
  return copy[String(language).toLowerCase().split('-')[0]] || copy.en;
}
