"""Read one continuous, authorized 2021 track and emit JSON to stdout."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET


def read_track(data):
    if len(data) > 50*1024*1024 or b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():
        raise ValueError('GPX is te groot of bevat een DTD')
    root = ET.fromstring(data)
    if root.tag.split('}')[-1] != 'gpx':
        raise ValueError('Geen GPX-bestand')
    segments = root.findall('./{*}trk/{*}trkseg')
    if len(segments) != 1:
        raise ValueError('Precies één aaneengesloten GPX-tracksegment vereist')
    points = []
    for p in segments[0].findall('./{*}trkpt'):
        lat, lon = float(p.attrib['lat']), float(p.attrib['lon'])
        if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError('Ongeldige GPS-coördinaat')
        ele = p.findtext('./{*}ele')
        ele = float(ele) if ele is not None else None
        if ele is not None and not math.isfinite(ele):
            raise ValueError('Ongeldige GPS-hoogte')
        if not points or (lat, lon) != (points[-1]['lat'], points[-1]['lon']):
            points.append({'lat': lat, 'lon': lon, 'ele': ele})
    if len(points) < 2:
        raise ValueError('Te weinig GPS-punten')
    return points


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--gpx', required=True)
    p.add_argument('--source', required=True, help='JSON met edition, url, license en attribution')
    p.add_argument('--output', help='Nieuw UTF-8-bestand, buiten de publieke build')
    args = p.parse_args()
    try:
        source = json.loads(Path(args.source).read_text(encoding='utf-8'))
        data = Path(args.gpx).read_bytes()
        source['geometrySha256'] = hashlib.sha256(data).hexdigest()
        source.setdefault('kind', 'gpx')
        result = json.dumps({'source': source, 'points': read_track(data)},
                            ensure_ascii=False, allow_nan=False, separators=(',', ':'))
        if args.output:
            with open(args.output, 'x', encoding='utf-8') as output:
                output.write(result)
        else:
            print(result)
    except (ValueError, KeyError, OSError, ET.ParseError) as exc:
        p.exit(1, str(exc)+'\n')
