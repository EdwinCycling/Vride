import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import locales from '../locales.json' with { type: 'json' };
import { WORLD_CIRCUITS } from '../assets/world-circuits.js';
import { WORLD_MAP_GRAPH, WORLD_MAP_START_OPTIONS } from '../assets/world-map-graph.js';

const localeNames = ['nl', 'de'];
const decodeHtml = value => value
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

const worldMapStrings = [
  ...WORLD_CIRCUITS.flatMap(route => [route.name, route.description]),
  ...WORLD_MAP_START_OPTIONS.flatMap(start => [start.label, start.note]),
  WORLD_MAP_GRAPH.title,
  ...WORLD_MAP_GRAPH.nodes.map(node => node.name),
  ...WORLD_MAP_GRAPH.segments.flatMap(segment => [segment.name, segment.landscape, segment.mapLabel?.text]),
  ...WORLD_MAP_GRAPH.junctions.flatMap(junction => [
    junction.name,
    ...(junction.branches || []).map(branch => branch.label),
    ...(junction.reverseBranches || []).map(branch => branch.label),
  ]),
].filter(Boolean);

const dialogStrings = [
  'Choose a set circuit or explore the world from a custom start point.',
  'Fictional world map', 'Connected roads and forest trails', 'Coastal roads', 'Gentle connectors',
  'Greenfell & Stelvio', 'Forest singletrack', 'Start points', 'Elevation profile',
  'Elevation in metres · distance in kilometres', '01 · CHOOSE A CIRCUIT', 'Find your circuit',
  'Choose a world circuit', '02 · START', 'Choose a start point', '02 · DIRECTION', 'Forward',
  "Follow the map's route flow", 'Reverse', 'Ride the same roads the other way',
  'About the landscape and roads', 'Small 1–30 m rises and flat bays; gradients up to 6%.',
  'Mostly level with gentle false flats, within ±2%.',
  '6.8 km climb, +315 m, with a separate return descent.',
  '13.9 km HC climb, about +1,174 m to the virtual pass, then 5.4 km of descent.',
  '15 km of rocky singletrack, dense woods, S-bends and steep switchbacks.', 'At a junction',
  'Left is the default. Stop pedaling briefly when the sign indicates the decision zone to take the right branch.',
  'Map preview and start setup. Follow connected roads and trails by choosing a branch at each junction.',
  'Save start setup', 'Compare routes',
  'Choose routes with the filters and select up to three to compare their elevation profiles side by side.',
  'Distance', 'All distances', 'Under 25 km', '25–50 km', '50–75 km', '75–100 km', '100+ km',
  'Climbing', 'All climbing', 'Under 250 m', '250–500 m', '500–1,000 m', '1,000–1,500 m', '1,500+ m',
  'Surface', 'All surfaces', 'Road', 'Mixed', 'Trail', 'Sand', 'Difficulty', 'All difficulty ratings',
  '1–2 stars', '2.5–3.5 stars', '4–4.5 stars', '5 stars', 'Available routes', 'Selected: 0 of 3',
  'Selected: {count} of 3', 'Compare profiles', 'Clear selection',
  'Choose at least two routes for side-by-side profiles.',
  'All profiles use the same height scale; distance uses each route length.',
  'Indicative difficulty from climbing per kilometre, total distance and virtual surface; use it as a guide.',
  'Compare route: {name}', 'Indicative difficulty: {rating} out of 5',
  'Elevation profile for {name}: {low}–{high} m over {distance} km', 'No routes match these filters.',
  'Free ride · choose your own start', 'Flat routes', 'Hills', 'Mountain routes', 'Combined routes',
  'Big routes · 10', 'GPX routes', 'Sections',
  '{distance} km · +{ascent} m · {surface} · {stars} out of 5 · {sections} sections · {roads} unique roads',
  '{sections} sections · {roads} unique roads',
  'Personal best: {time}', 'PB {time} · at {distance}: {delta}',
  'Previous personal best: {time} · {date}', 'Faster than previous record by {time}',
  'TIME TRIAL · START → FINISH · {category}',
];

function missingTranslations(sources, language) {
  return [...new Set(sources)].filter(source => !Object.hasOwn(locales[language], source));
}

test('every world circuit, start, road label and junction has NL and DE text', () => {
  assert.equal(WORLD_CIRCUITS.length, 58);
  assert.equal(WORLD_CIRCUITS.filter(route => route.category === 'big').length, 10);
  assert.equal(WORLD_MAP_START_OPTIONS.length, 17);
  assert.ok(new Set(worldMapStrings).size >= 200);
  for (const language of localeNames) assert.deepEqual(missingTranslations(worldMapStrings, language), []);
});

test('world map dialog copy and details are translated in NL and DE', () => {
  for (const language of localeNames) assert.deepEqual(missingTranslations(dialogStrings, language), []);
});

test('static app copy and the account page load the shared translation module', async () => {
  const files = ['index.html', 'ride.html', 'account.html'];
  for (const file of files) {
    const html = (await readFile(new URL(`../${file}`, import.meta.url), 'utf8'))
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '');
    const sources = [];
    for (const match of html.matchAll(/>([^<>]+)</g)) {
      const value = decodeHtml(match[1]).replace(/\s+/g, ' ').trim();
      if (value && !/^[\s·•→←↗×|—–-]+$/.test(value)) sources.push(value);
    }
    for (const match of html.matchAll(/\b(?:aria-label|aria-description|alt|title|placeholder)="([^"]+)"/gi)) {
      const value = decodeHtml(match[1]).replace(/\s+/g, ' ').trim();
      if (value) sources.push(value);
    }
    const exempt = new Set(['i','English', 'Nederlands', 'Deutsch', '☰', '↓', '18.4', 'GPX', '3D', '€0', '⌁', '◉', '☼', '31.8 km', '+486 m', '1,862', '01', '02', '03', 'N', 'E', 'S', 'W', 'AI', '% ·', '00:00', '— W', '25 W']);
    const userCopy = [...new Set(sources)].filter(value => !exempt.has(value) && !/^[\d.,+% mkm/h€-]+$/i.test(value));
    for (const language of localeNames) assert.deepEqual(missingTranslations(userCopy, language), [], `${file} (${language})`);
    assert.match(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'), /\/i18n\.js\?v=\d+/);
  }
});
