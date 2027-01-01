import { SaxesParser } from 'saxes';

const TCX_NS = 'http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2';
export const MAX_TCX_BYTES = 900_000;
const MAX_TCX_NODES = 250_000;
const MAX_TCX_DEPTH = 64;
const MAX_TCX_TRACKPOINTS = 12_000;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/;

const invalid = () => { throw new Error('Invalid TCX.'); };

/**
 * Validate an uploaded TCX as bounded, well-formed XML before forwarding it to Strava.
 * The parser is event-based, does not resolve external resources, and rejects DTDs so
 * custom entity declarations cannot be introduced. The input is returned untouched by
 * the caller; this is validation only, not a rewrite or lossy normalization.
 */
export function validTcx(value) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) return false;
  if (Buffer.byteLength(value, 'utf8') > MAX_TCX_BYTES) return false;

  try {
    const parser = new SaxesParser({ xmlns: true, position: false });
    const stack = [];
    let nodeCount = 0;
    let rootSeen = false;
    let rootValid = false;
    let activitiesContainers = 0;
    let activities = 0;
    let laps = 0;
    let tracks = 0;
    let trackpoints = 0;
    let validSport = false;

    parser.on('doctype', invalid);
    parser.on('processinginstruction', ({ target }) => {
      if (String(target).toLowerCase() === 'xml-stylesheet') invalid();
    });
    parser.on('xmldecl', ({ encoding }) => {
      if (encoding && String(encoding).toLowerCase() !== 'utf-8' && String(encoding).toLowerCase() !== 'utf8') invalid();
    });
    parser.on('opentag', tag => {
      if (++nodeCount > MAX_TCX_NODES || stack.length + 1 > MAX_TCX_DEPTH) invalid();
      const parent = stack.at(-1);
      const frame = { local: tag.local, uri: tag.uri, text: '', hasChild: false, timeCount: 0 };
      if (parent) {
        parent.hasChild = true;
        if (parent.local === 'Time' && parent.uri === TCX_NS) invalid();
      }
      if (!parent) {
        if (rootSeen) invalid();
        rootSeen = true;
        rootValid = tag.local === 'TrainingCenterDatabase' && tag.uri === TCX_NS;
        if (!rootValid) invalid();
      } else if (parent.uri === TCX_NS && tag.uri === TCX_NS) {
        if (parent.local === 'TrainingCenterDatabase' && tag.local === 'Activities') activitiesContainers++;
        if (parent.local === 'Activities' && tag.local === 'Activity') {
          activities++;
          const sport = tag.attributes?.Sport?.value;
          validSport = ['biking', 'cycling'].includes(String(sport ?? '').toLowerCase());
        }
        if (parent.local === 'Activity' && tag.local === 'Lap') laps++;
        if (parent.local === 'Lap' && tag.local === 'Track') tracks++;
        if (parent.local === 'Track' && tag.local === 'Trackpoint') trackpoints++;
        if (parent.local === 'Trackpoint' && tag.local === 'Time') parent.timeCount++;
      }
      stack.push(frame);
    });
    parser.on('text', text => {
      const current = stack.at(-1);
      if (current && current.uri === TCX_NS && current.local === 'Time') current.text += text;
    });
    parser.on('closetag', tag => {
      const current = stack.pop();
      if (!current || current.local !== tag.local || current.uri !== tag.uri) invalid();
      if (current.uri === TCX_NS && current.local === 'Time' &&
        (!DATE_TIME.test(current.text.trim()) || !Number.isFinite(Date.parse(current.text.trim())))) invalid();
      if (current.uri === TCX_NS && current.local === 'Trackpoint' && current.timeCount !== 1) invalid();
    });
    parser.write(value).close();

    return rootSeen && rootValid && stack.length === 0 && activitiesContainers === 1 &&
      activities === 1 && validSport && laps > 0 && tracks > 0 &&
      trackpoints > 0 && trackpoints <= MAX_TCX_TRACKPOINTS;
  } catch {
    return false;
  }
}
