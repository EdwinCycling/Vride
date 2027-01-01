export function mountRaceHud({ root = document.body } = {}) {
  let stylesheet = document.getElementById('raceHudStylesheet');
  if (!stylesheet) {
    stylesheet = document.createElement('link');
    stylesheet.id = 'raceHudStylesheet';
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/assets/race-hud.css?v=3';
    document.head.append(stylesheet);
  }
  const panel = document.createElement('aside');
  panel.className = 'race-hud';
  panel.setAttribute('aria-label', 'Wedstrijdstand');
  panel.tabIndex = 0;
  panel.hidden = true;
  panel.innerHTML = `
    <header class="race-hud__header"><span class="race-hud__eyebrow">WERELD RACE</span><span class="race-hud__status" data-field="status">Wachten</span></header>
    <section class="race-hud__hero" aria-label="Huidige positie"><div><strong class="race-hud__rank" data-field="rank">—</strong><span class="race-hud__total" data-field="field-size"></span></div><div class="race-hud__distance" data-field="distance" hidden></div><span class="race-hud__caption">POSITIE</span></section>
    <section class="race-hud__leader"><span>KOP VAN DE RACE</span><strong data-field="leader">—</strong></section>
    <section class="race-hud__section"><h2>Groepen</h2><ul class="race-hud__groups" data-list="groups"></ul></section>
    <section class="race-hud__section"><h2>Dichtbij</h2><ul class="race-hud__riders" data-list="riders"></ul></section>
    <section class="race-hud__section race-hud__standings-section" data-field="standings-section" hidden><h2>Stand</h2><ol class="race-hud__standings" data-list="standings"></ol></section>
    <section class="race-hud__draft" data-field="draft" hidden><span class="race-hud__draft-icon" aria-hidden="true">↗</span><div><strong data-field="draft-title">In de slipstream</strong><small data-field="draft-detail"></small><strong class="race-hud__draft-percent" data-field="draft-percent" hidden></strong></div></section>
    <section class="race-hud__finish" data-field="finish" hidden><span class="race-hud__eyebrow">FINISH</span><strong data-field="finish-time">Gefinisht</strong><div data-field="result"></div><ol data-list="results"></ol></section>`;
  root.append(panel);
  const field = name => panel.querySelector(`[data-field="${name}"]`);
  const list = name => panel.querySelector(`[data-list="${name}"]`);
  const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const gap = (meters, direction = 'behind') => {
    if (!finite(meters)) return '—';
    const value = Math.abs(Number(meters));
    if (value < 1000) return `${Math.round(value)} m ${direction}`;
    return `${(value / 1000).toFixed(1)} km ${direction}`;
  };
  const time = seconds => {
    if (!finite(seconds)) return '—';
    const safe = Math.max(0, Math.floor(Number(seconds)));
    return `${String(Math.floor(safe / 3600)).padStart(2, '0')}:${String(Math.floor(safe / 60) % 60).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
  };
  const directionLabel = value => ({ ahead: 'voor', behind: 'achter', 'with you': 'met jou' }[value] || value);
  const fieldGap = (meters, direction = 'behind') => gap(meters, directionLabel(direction));
  const groupLabel = value => ({ 'Your group': 'Jouw groep', 'Group ahead': 'Groep voor je', 'Group behind': 'Groep achter je' }[value] || value);
  const displayName = value => typeof value === 'string' && value.trim() ? value.trim() : '';
  const bib = value => finite(value) && Number(value) >= 0 ? `#${String(Math.round(Number(value))).padStart(2, '0')}` : '';
  const row = (primary, secondary) => {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const detail = document.createElement('span');
    title.textContent = primary;
    detail.textContent = secondary;
    item.append(title, detail);
    return item;
  };
  let frozen = false;
  let snapshot = null;

  function render(data = {}) {
    if (frozen || !data || typeof data !== 'object') return false;
    snapshot = structuredClone(data);
    const hasPosition = finite(data.position) && Number(data.position) >= 1;
    const rank = hasPosition ? Math.round(Number(data.position)) : null;
    const fieldSize = finite(data.fieldSize) && Number(data.fieldSize) >= 1 ? Math.round(Number(data.fieldSize)) : null;
    field('rank').textContent = rank === null ? '—' : String(rank);
    field('field-size').textContent = fieldSize === null ? '' : `/${fieldSize}`;
    field('status').textContent = data.finished ? (data.finishLabel === 'DNF' ? 'Niet gefinisht' : 'Gefinisht') : data.started === false ? 'Klaar' : 'Rijdt';
    field('leader').textContent = rank === 1 ? 'Je ligt aan kop' : fieldGap(data.leaderGapMeters, 'ahead');
    const distance = finite(data.distanceMeters) && Number(data.distanceMeters) >= 0 ? Number(data.distanceMeters) / 1000 : null;
    const total = finite(data.totalDistanceMeters) && Number(data.totalDistanceMeters) > 0 ? Number(data.totalDistanceMeters) / 1000 : null;
    const km = value => String(value.toFixed(1)).replace('.', ',');
    field('distance').hidden = distance === null;
    field('distance').textContent = distance === null ? '' : `${km(distance)}${total === null ? '' : ` / ${km(total)}`} km`;


    const groups = Array.isArray(data.groups) ? data.groups.slice(0, 4) : [];
    list('groups').replaceChildren(...groups.map(group => row(
      groupLabel(displayName(group.label)) || 'Groep',
      group.solo === true ? '' : `${finite(group.riderCount) ? `${Math.max(0, Math.round(Number(group.riderCount)))} renners · ` : ''}${fieldGap(group.gapMeters, group.direction || 'ahead')}`
    )));
    if (!groups.length) list('groups').replaceChildren(row('Geen groepsinformatie', ''));

    const riders = Array.isArray(data.nearbyRiders) ? data.nearbyRiders.slice(0, 3) : [];
    list('riders').replaceChildren(...riders.map(rider => row(
      [bib(rider.number), displayName(rider.name)].filter(Boolean).join(' ') || (finite(rider.number) ? `Renner ${rider.number}` : 'Onbekende renner'),
      `${fieldGap(rider.gapMeters, rider.direction || 'ahead')}${rider.group ? ` · ${rider.group}` : ''}`
    )));
    if (!riders.length) list('riders').replaceChildren(row('Geen renners dichtbij', ''));

    const standings = Array.isArray(data.standings) ? data.standings.slice(0, 5) : [];
    field('standings-section').hidden = standings.length === 0;
    list('standings').replaceChildren(...standings.map((rider, index) => {
      const number = rider.number ?? rider.riderNumber ?? rider.bibNumber;
      const name = displayName(rider.name);
      const position = finite(rider.position) && Number(rider.position) >= 1 ? Math.round(Number(rider.position)) : index + 1;
      const identity = [bib(number), name].filter(Boolean).join(' ');
      return row(`${position}. ${identity || 'Unnamed rider'}`, finite(rider.elapsedSeconds) ? time(rider.elapsedSeconds) : '');
    }));

    const draft = data.drafting;
    field('draft').hidden = !draft?.active;
    const explicitReduction = finite(draft?.dragReductionPct) && Number(draft.dragReductionPct) >= 0 && Number(draft.dragReductionPct) <= 100
      ? Number(draft.dragReductionPct) : null;
    const reduction = explicitReduction ?? (finite(draft?.dragFactor) && Number(draft.dragFactor) >= 0 && Number(draft.dragFactor) <= 1
      ? (1 - Number(draft.dragFactor)) * 100 : null);
    field('draft-percent').hidden = !draft?.active || reduction === null;
    field('draft-percent').textContent = reduction === null ? '' : `${Math.round(reduction)}% minder luchtweerstand`;
    if (draft?.active) {
      field('draft-title').textContent = displayName(draft.riderName) ? `In het wiel van ${displayName(draft.riderName)}` : 'In de slipstream';
      field('draft-detail').textContent = [finite(draft.distanceMeters) ? `${Math.round(Math.abs(Number(draft.distanceMeters)))} m voor je` : '', finite(draft.benefitWatts) ? `${Math.round(draft.benefitWatts)} W minder nodig` : ''].filter(Boolean).join(' · ');
    }

    field('finish').hidden = !data.finished;
    if (data.finished) {
      frozen = true;
      field('finish-time').textContent = data.finishLabel || time(data.elapsedSeconds);
      field('result').textContent = data.resultLabel || `Positie ${rank ?? '—'}${fieldSize === null ? '' : `/${fieldSize}`}${finite(data.gapToWinnerSeconds) ? ` · ${Number(data.gapToWinnerSeconds) === 0 ? 'Winnaar' : `+${time(data.gapToWinnerSeconds)}`}` : ''}`;
      const results = Array.isArray(data.results) ? data.results.slice(0, 5) : [];
      list('results').replaceChildren(...results.map((result, index) => row(
        `${finite(result.position) ? Math.round(Number(result.position)) : index + 1}. ${[bib(result.number ?? result.riderNumber ?? result.bibNumber), displayName(result.name)].filter(Boolean).join(' ') || 'Unnamed rider'}`,
        finite(result.elapsedSeconds) ? time(result.elapsedSeconds) : ''
      )));
    }
    panel.hidden = false;
    return true;
  }

  return {
    panel,
    render,
    reset: () => { frozen = false; snapshot = null; panel.hidden = true; },
    getSnapshot: () => snapshot ? structuredClone(snapshot) : null,
    destroy: () => panel.remove()
  };
}

