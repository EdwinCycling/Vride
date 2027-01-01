import test from 'node:test';
import assert from 'node:assert/strict';
import { validTcx } from '../strava/tcx-validation.mjs';
import { createStravaHandler } from '../strava/core.mjs';

const NS = 'http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2';
const point = (time = '2027-01-01T10:00:00Z') => `<Trackpoint><Time>${time}</Time></Trackpoint>`;
const tcx = (points = point() + point('2027-01-01T10:00:01Z'), extra = '') =>
  `<?xml version="1.0" encoding="UTF-8"?><TrainingCenterDatabase xmlns="${NS}"><Author><Name>vRide</Name></Author><Activities><Activity Sport="Biking"><Id>2027-01-01T10:00:00Z</Id><Notes>native exporter optional metadata</Notes><Lap StartTime="2027-01-01T10:00:00Z"><TotalTimeSeconds>1</TotalTimeSeconds><DistanceMeters>1</DistanceMeters><Track>${points}</Track></Lap></Activity></Activities>${extra}</TrainingCenterDatabase>`;

test('accepts a structurally valid TCX with native optional metadata and leaves caller data unchanged', () => {
  const document = tcx();
  assert.equal(validTcx(document), true);
  assert.match(document, /<Author>/);
  assert.match(document, /<Notes>native exporter optional metadata<\/Notes>/);
});

test('rejects malformed XML, wrong root or namespace, and incomplete TCX structure', () => {
  assert.equal(validTcx('<TrainingCenterDatabase>'), false);
  assert.equal(validTcx('<TrainingCenterDatabase xmlns="urn:not-tcx"><Activities/></TrainingCenterDatabase>'), false);
  assert.equal(validTcx('<html><body>not TCX</body></html>'), false);
  assert.equal(validTcx(`<?xml version="1.0"?><TrainingCenterDatabase xmlns="${NS}"><Activities><Activity Sport="Biking"/></Activities></TrainingCenterDatabase>`), false);
  assert.equal(validTcx(tcx('<Trackpoint><DistanceMeters>1</DistanceMeters></Trackpoint>')), false);
  assert.equal(validTcx(tcx(point('not-a-timestamp') + point('2027-01-01T10:00:01Z'))), false);
  assert.equal(validTcx(tcx() + '<TrainingCenterDatabase/>'), false);
});

test('rejects DTD/entity declarations and stylesheet processing instructions without resolving them', () => {
  const externalEntity = `<?xml version="1.0"?><!DOCTYPE TrainingCenterDatabase [<!ENTITY probe SYSTEM "https://example.invalid/never-fetch">]>${tcx().replace('<?xml version="1.0" encoding="UTF-8"?>', '').replace('<Notes>native exporter optional metadata</Notes>', '<Notes>&probe;</Notes>')}`;
  assert.equal(validTcx(externalEntity), false);
  assert.equal(validTcx(`<?xml version="1.0"?><?xml-stylesheet href="https://example.invalid/never-fetch"?>${tcx().replace('<?xml version="1.0" encoding="UTF-8"?>', '')}`), false);
});

test('rejects UTF-8 byte overflow, excessive nesting, and excessive trackpoints', () => {
  assert.equal(validTcx(tcx() + '🙂'.repeat(225_000)), false);
  const nested = '<N>'.repeat(64) + 'x' + '</N>'.repeat(64);
  assert.equal(validTcx(tcx().replace('<Notes>native exporter optional metadata</Notes>', `<Notes>${nested}</Notes>`)), false);
  const tooManyPoints = Array.from({ length: 12_001 }, (_, index) => point(`2027-01-01T10:${String(Math.floor(index / 60) % 60).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}Z`)).join('');
  assert.equal(Buffer.byteLength(tcx(tooManyPoints), 'utf8') < 900_000, true);
  assert.equal(validTcx(tcx(tooManyPoints)), false);
});

test('invalid TCX is rejected before any external Strava request', async () => {
  const store = {
    async getConnection() { return { scope: 'activity:write' }; },
  };
  let externalRequests = 0;
  const handler = createStravaHandler({
    verifyIdToken: async () => ({ uid: 'synthetic-owner' }), store,
    config: { clientId: 'synthetic', clientSecret: 'synthetic', callbackUrl: 'https://ride.example/callback', appOrigin: 'https://ride.example' },
    fetchImpl: async () => { externalRequests++; throw new Error('test must not call Strava'); },
  });
  const invalidXml = `<?xml version="1.0"?><!DOCTYPE TrainingCenterDatabase [<!ENTITY probe SYSTEM "https://example.invalid/never-fetch">]>${tcx().replace('<?xml version="1.0" encoding="UTF-8"?>', '')}`;
  const response = await handler(new Request('https://ride.example/api/strava/upload', {
    method: 'POST', headers: { Authorization: 'Bearer synthetic', 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'synthetic-ride', tcx: invalidXml }),
  }));
  assert.equal(response.status, 400);
  assert.equal(externalRequests, 0);
});
