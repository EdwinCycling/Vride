// Convert the public Natural Earth 1:50m Admin 0 countries GeoJSON.
// Usage: node tools/build-indiana-countries.cjs <source.geojson>
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = fs.readFileSync(process.argv[2]);
const sha256 = crypto.createHash('sha256').update(source).digest('hex');
if (sha256 !== '3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb') {
  throw new Error('Unexpected Natural Earth source; review the new edition before replacing the data');
}
const collection = JSON.parse(source);
if (collection.type !== 'FeatureCollection') throw new Error('Invalid GeoJSON');
const countries = collection.features.map(({properties, geometry}) => {
  const code = /^[A-Z]{2}$/.test(properties.ISO_A2_EH) ? properties.ISO_A2_EH : null;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
    geometry.type === 'MultiPolygon' ? geometry.coordinates : null;
  if (!polygons) throw new Error('Unexpected geometry');
  return [code, polygons.map(polygon => polygon.map(ring => ring.map(([x, y]) =>
    [Number(x.toFixed(5)), Number(y.toFixed(5))])))];
});
const destination = path.join(__dirname, '..', 'assets', 'geo-public', 'ne-countries-50m-v1.json');
fs.writeFileSync(destination, JSON.stringify({sourceSha256: sha256, countries}) + '\n');
console.log('Natural Earth country boundaries written.');
