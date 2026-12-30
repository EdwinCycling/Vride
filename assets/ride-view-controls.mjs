// Shared by the ride screen and its phone controller.
export const CAMERA_VIEWS = Object.freeze([
  { id: 'pov', nl: 'Eerste persoon', en: 'POV', de: 'Erste Person', description: 'Kijk over het stuur.' },
  { id: 'rear', nl: 'Achterom', en: 'Rear', de: 'Nach hinten', description: 'Kijk achterom vanaf de fiets.' },
  { id: 'high', nl: 'Hoog achter', en: 'High', de: 'Hoch von hinten', description: 'Overzicht van de weg van boven en achteren.' },
  { id: 'helicopter', nl: 'Helikopter', en: 'Helicopter', de: 'Helikopter', description: 'Luchtbeeld dat de rijder volgt.' },
  { id: 'chase', nl: 'Volgcamera', en: 'Chase', de: 'Verfolgerkamera', description: 'Dicht achter de rijder.' },
  { id: 'left', nl: 'Links naast de rijder', en: 'Left side', de: 'Links neben dem Fahrer', description: 'Zijaanzicht vanaf links.' },
  { id: 'right', nl: 'Rechts naast de rijder', en: 'Right side', de: 'Rechts neben dem Fahrer', description: 'Zijaanzicht vanaf rechts.' },
  { id: 'front', nl: 'Vooraanzicht', en: 'Front', de: 'Frontalansicht', description: 'Kijk de rijder vanaf de voorkant aan.' }
].map(Object.freeze));

export const cameraIndex = id => CAMERA_VIEWS.findIndex(view => view.id === id);
export const nextCamera = id => CAMERA_VIEWS[(Math.max(0, cameraIndex(id)) + 1) % CAMERA_VIEWS.length].id;
export const cameraLabel = (view, language = 'nl') => view[language] || view.en;

const cameraWords = {
  pov: ['eerste persoon', 'stuur', 'pov', 'first person', 'erste person'],
  rear: ['achterom', 'achteruit kijken', 'rear', 'look back', 'nach hinten'],
  high: ['hoog achter', 'hoog', 'high', 'hoch von hinten'],
  helicopter: ['helikopter', 'helicopter'],
  chase: ['volgcamera', 'dicht achter', 'chase', 'verfolgerkamera'],
  left: ['links naast de rijder', 'links', 'left side', 'links neben dem fahrer'],
  right: ['rechts naast de rijder', 'rechts', 'right side', 'rechts neben dem fahrer'],
  front: ['vooraanzicht', 'voor', 'front', 'frontalansicht']
};
const normalize = text => String(text ?? '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(?:alsjeblieft|please) /, '').replace(/ (?:alsjeblieft|please)$/, '');

/** Match complete phrases so ordinary conversation cannot trigger a command. */
export function parseViewVoiceCommand(text) {
  const phrase = normalize(text);
  if (['verberg vensters', 'verberg alle vensters', 'verberg info', 'alles verbergen', 'hide', 'hide info', 'hide windows', 'verbergen', 'hidden', 'ausblenden', 'verstecken', 'alle fenster ausblenden'].includes(phrase))
    return { type: 'visibility', visible: false };
  if (['toon vensters', 'toon alle vensters', 'toon info', 'alles tonen', 'show', 'show info', 'show windows', 'info', 'display', 'tonen', 'anzeigen', 'zeigen', 'alle fenster anzeigen'].includes(phrase))
    return { type: 'visibility', visible: true };
  if (['volgende camera', 'volgend camerastandpunt', 'next camera', 'next view', 'nachste kamera'].includes(phrase))
    return { type: 'next' };
  for (const [view, words] of Object.entries(cameraWords)) {
    if (words.some(word => phrase === 'camera ' + word || phrase === 'camerastandpunt ' + word ||
        phrase === 'camera to ' + word || phrase === 'view ' + word || phrase === 'kamera ' + word))
      return { type: 'view', view };
  }
  return null;
}
export function viewVoiceCommands(language = 'nl') {
  if (language === 'de') return ['Alle Fenster ausblenden', 'Alle Fenster anzeigen', 'Nächste Kamera', ...CAMERA_VIEWS.map(view => 'Kamera ' + view.de)];
  return language === 'nl'
    ? ['Verberg alle vensters', 'Toon alle vensters', 'Volgende camera', ...CAMERA_VIEWS.map(view => 'Camera ' + view.nl)]
    : ['Hide windows', 'Show windows', 'Next camera', ...CAMERA_VIEWS.map(view => 'Camera ' + view.en)];
}

/** Road samples have x/y/z and a normalized horizontal tangent tx/tz. */
export function extraCameraPose(id, rider, station, sampleRoad) {
  if (!['chase', 'left', 'right', 'front'].includes(id)) return null;
  const sign = id === 'left' ? -1 : id === 'right' ? 1 : 0;
  const distance = id === 'chase' ? -5 : id === 'front' ? 5.5 : 0;
  const base = distance ? (sampleRoad(Math.max(0, station + distance)) ?? rider) : rider;
  const lateral = sign * 4.2;
  const position = {
    x: base.x - base.tz * lateral,
    y: base.y + (sign ? 1.9 : 2.15),
    z: base.z + base.tx * lateral
  };
  const ahead = id === 'chase' ? 3 : 0.6;
  const target = { x: rider.x + rider.tx * ahead, y: rider.y + 1.1, z: rider.z + rider.tz * ahead };
  return { position, target, fov: id === 'chase' ? 65 : 62 };
}

/** Speech recognition is started only after an explicit user action. */
export function createRideVoiceControl({ Recognition, language = () => 'nl-NL', onCommand, onState = () => {} }) {
  let recognition = null, listening = false;
  const supported = typeof Recognition === 'function';
  function stop() {
    listening = false;
    if (recognition) { try { recognition.stop(); } catch { /* Already stopped. */ } }
    onState('off');
  }
  function start() {
    if (!supported) { onState('unsupported'); return false; }
    if (listening) return true;
    const current = new Recognition();
    recognition = current;
    current.lang = language();
    current.continuous = true;
    current.interimResults = false;
    current.onresult = event => {
      if (!listening || recognition !== current) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) onCommand(result[0].transcript);
      }
    };
    current.onerror = event => {
      if (recognition !== current) return;
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error)) {
        listening = false;
        onState(event.error === 'audio-capture' ? 'no-microphone' : 'blocked');
      } else if (!['no-speech', 'aborted'].includes(event.error)) {
        listening = false;
        onState('error');
      }
    };
    current.onend = () => {
      if (listening && recognition === current) {
        try { current.start(); } catch { listening = false; onState('error'); }
      }
    };
    listening = true;
    try { current.start(); onState('listening'); return true; }
    catch { listening = false; onState('error'); return false; }
  }
  return { start, stop, supported, isListening: () => listening };
}

/** Restore hidden modal windows on the first interaction without activating a hidden control. */
export function bindCleanDialogVisibility(document, isClean, setClean) {
  const restore = event => {
    if (!isClean() || !document.querySelector('dialog[open]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setClean(false);
  };
  document.addEventListener('click', restore, true);
  document.addEventListener('keydown', restore, true);
  return () => {
    document.removeEventListener('click', restore, true);
    document.removeEventListener('keydown', restore, true);
  };
}
