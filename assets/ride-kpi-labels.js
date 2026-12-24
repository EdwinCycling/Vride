export const KPI_FAMILY_ORDER = ['power','heart','cadence','speed','elevation','ride','performance','other'];

const languageLabels = {
  nl: { current:'Nu', average:'Gem.', max:'Max.', best:'Beste', climb:'Klim', descent:'Daal', grade:'Helling', dist:'Afst.', time:'Rittijd', elapsed:'Tijd', leftRight:'L/R', start:'Start', pause:'Pauze' },
  en: { current:'Now', average:'Avg', max:'Max', best:'Best', climb:'Ascent', descent:'Descent', grade:'Grade', dist:'Dist.', time:'Ride time', elapsed:'Time', leftRight:'L/R', start:'Start', pause:'Pause' },
  de: { current:'Akt.', average:'Ø', max:'Max.', best:'Bestw.', climb:'Aufstieg', descent:'Abstieg', grade:'Steig.', dist:'Dist.', time:'Fahrzeit', elapsed:'Zeit', leftRight:'L/R', start:'Start', pause:'Pause' },
};
const core = { power:'W', heartRate:'bpm', cadence:'rpm', speed:'km/h' };
const iconShapes = {
  power:'<path d="M13 2 4 14h7l-1 8 10-12h-7z"/>',
  heart:'<path d="M20.7 5.7a4.8 4.8 0 0 0-6.8 0L12 7.6l-1.9-1.9a4.8 4.8 0 0 0-6.8 6.8l1.9 1.9 6.8 6.8 6.8-6.8 1.9-1.9a4.8 4.8 0 0 0 0-6.8z"/>',
  cadence:'<circle cx="10" cy="10" r="3"/><path d="m12 12 5 5m-4 0h8M8 8 4 4M2 4h6"/>',
  speed:'<path d="M4.6 18a9 9 0 1 1 14.8 0H4.6zM12 14l4-5"/>',
  elevation:'<path d="m2 19 7-12 4 7 3-4 6 9z"/>',
  ride:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  performance:'<path d="M3 19V5m0 14h18M7 14l4-4 4 3 5-7"/>',
};
export function kpiIcon(family) {
  const shape = iconShapes[family];
  return shape ? '<svg class="kpi-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>' : '';
}

export function compactKpiLabel(key, fallback, language = 'en') {
  const words = languageLabels[language.split('-')[0]] ?? languageLabels.en;
  const roll = /^roll:(power|speed|cadence|heartRate):(\d+)$/.exec(key);
  if (roll) {
    const seconds = Number(roll[2]);
    return words.average + ' ' + (seconds >= 60 ? (seconds / 60) + 'm' : seconds + 's') + ' ' + core[roll[1]];
  }
  for (const [base, unit] of Object.entries(core)) {
    const name = base[0].toUpperCase() + base.slice(1);
    if (key === base) return words.current + ' ' + unit;
    if (key === 'avg' + name) return words.average + ' ' + unit;
    if (key === 'max' + name) return words.max + ' ' + unit;
  }
  const split = /^(last|current|completed)Km(Power|Speed|HeartRate|Time)$/.exec(key);
  if (split) {
    const tag = ({last: language.startsWith('nl') ? 'Vr.' : 'Prev', current:words.current, completed: language.startsWith('nl') ? 'Laatste' : 'Last'})[split[1]];
    const unit = ({Power:'W',Speed:'km/h',HeartRate:'bpm',Time:words.elapsed})[split[2]];
    return tag + ' km ' + unit;
  }
  const best = /^best(\d+)([sm])$/.exec(key);
  if (best) return words.best + ' ' + best[1] + best[2] + ' W';
  const powerWindow = /^(ftp)(5m|20m)(Pct)?$/.exec(key);
  if (powerWindow) return 'FTP ' + powerWindow[2] + ' ' + (powerWindow[3] ? '%' : 'W');
  return ({
    etaMinutes:'ETA min', routeDistancePct:words.dist + ' %', routeAscentPct:words.climb + ' %', routeEtaPct:'ETA %',
    fps:'FPS', grade:words.grade + ' %', avgGrade:words.average + ' ' + words.grade,
    elevation:'Alt. m', maxElevation:words.max + ' alt. m', totalAscent:words.climb + ' m', totalDescent:words.descent + ' m',
    distance:words.dist + ' km', elapsed:words.time, totalTime:words.elapsed, wattsKg:'W/kg',
    liveFtpPct:words.current + ' % FTP', ftp:words.average + ' % FTP', np:'NP W', intensity:'IF', tss:'TSS',
    variability:'VI', balance:words.leftRight + ' %', hrv:'HRV ms',
    ascentLastKm:words.climb + ' / km', descentLastKm:words.descent + ' / km',
    startTime:words.start, currentTime:words.current, pausedTime:words.pause,
    calories:'kcal', energy:'kJ', energyDevice:'Sensor kJ', heartZoneTime:'HR %', powerZoneTime:'W %',

  })[key] ?? fallback;
}
