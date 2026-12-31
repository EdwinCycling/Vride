// Shared selection and record rules for timed courses and untimed mountain rides.
export const TIME_TRIAL_CATEGORIES = Object.freeze([
  ['flat', 'Vlak'], ['hilly', 'Heuvelachtig'], ['mountain', 'Bergachtig']
]);

export function isTimedWorldTrial(trial, requested = false) {
  return Boolean(trial && trial.timeTrialEligible!==false && (trial.mountainRoute !== true || requested === true));
}

export function timeTrialGroups(routes) {
  const ordinary = routes.filter(route => !route.timeTrialTier);
  const challenges = routes.filter(route => route.timeTrialTier);
  return [
    ...TIME_TRIAL_CATEGORIES.map(([id, label]) => ({
      key: id, label: ({flat:'Vlakke tijdritten',hilly:'Heuvelachtige tijdritten',mountain:'Bergachtige tijdritten'})[id],
      rows: ordinary.filter(route => (route.timeTrialCategory || 'hilly') === id)
    })),
    { key: 'challenge', label: 'Uitdagingen', rows: challenges }
  ].filter(group => group.rows.length);
}

export function timeTrialRecordFor(route, records) {
  const key=route?.courseRevision?route.id+'@'+route.courseRevision:route?.id;
  const record = records?.get(key)??records?.get(route?.id);
  return record && (record.courseRevision??null)===(route.courseRevision??null) && Number.isFinite(route.distanceMeters) &&
    Math.abs(record.distanceMeters - route.distanceMeters) <= 1 ? record : null;
}

export function formatTimeTrialTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const ticks = Math.round(seconds * 100);
  const hours = Math.floor(ticks / 360000);
  const minutes = Math.floor(ticks / 6000) % 60;
  const whole = Math.floor(ticks / 100) % 60;
  const fraction = ticks % 100;
  const pad = value => String(value).padStart(2, '0');
  return (hours ? hours + ':' : '') + pad(minutes) + ':' + pad(whole) + '.' + pad(fraction);
}
