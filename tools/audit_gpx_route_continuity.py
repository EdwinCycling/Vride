"""Inspect local GPX continuity without exporting coordinates or modifying tracks."""

import argparse
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET


def distance_m(a, b):
    lat1, lon1 = map(math.radians, a[:2])
    lat2, lon2 = map(math.radians, b[:2])
    h = math.sin((lat2-lat1)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return 2 * 6371008.8 * math.asin(math.sqrt(min(1, h)))


def audit_segments(segments, gap_m=15, grade_limit=.25):
    if not math.isfinite(gap_m) or gap_m <= 0 or not math.isfinite(grade_limit) or grade_limit <= 0:
        raise ValueError('Positive finite thresholds required')
    result = dict(segments=0, points=0, invalid=0, missingElevation=0, gaps=0,
                  steepSamples=0, maxStepM=0, maxAbsGrade=0, lengthM=0)
    for segment in segments:
        if not segment:
            continue
        result['segments'] += 1
        previous = None
        for point in segment:
            result['points'] += 1
            lat, lon, ele = point
            if not (isinstance(lat, (float, int)) and isinstance(lon, (float, int))
                    and math.isfinite(lat) and math.isfinite(lon) and abs(lat) <= 90 and abs(lon) <= 180):
                result['invalid'] += 1
                previous = None
                continue
            if ele is None or not math.isfinite(ele):
                result['missingElevation'] += 1
                ele = None
            current = (lat, lon, ele)
            if previous:
                step = distance_m(previous, current)
                result['lengthM'] += step
                result['maxStepM'] = max(result['maxStepM'], step)
                result['gaps'] += int(step > gap_m)
                if step > 1 and ele is not None and previous[2] is not None:
                    grade = abs(ele-previous[2])/step
                    result['maxAbsGrade'] = max(result['maxAbsGrade'], grade)
                    result['steepSamples'] += int(grade > grade_limit)
            previous = current
    return result


def read_segments(path):
    def number(value):
        try:
            return float(value)
        except (ValueError, TypeError):
            return None

    root = ET.parse(path).getroot()
    segments = []
    for element in root.iter():
        if element.tag.rsplit('}', 1)[-1] != 'trkseg':
            continue
        points = []
        for p in element:
            if p.tag.rsplit('}', 1)[-1] != 'trkpt':
                continue
            ele = next((number(c.text) for c in p if c.tag.rsplit('}', 1)[-1] == 'ele'), None)
            points.append((number(p.get('lat')), number(p.get('lon')), ele))
        segments.append(points)
    return segments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=Path(__file__).resolve().parents[1]/'output'/'routes')
    parser.add_argument('--gap-m', type=float, default=15)
    parser.add_argument('--grade-limit', type=float, default=.25)
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--assert-continuous', action='store_true')
    args = parser.parse_args()
    files = sorted(args.directory.glob('*.gpx'))
    if not files:
        parser.error('No local GPX files found')
    rows = [dict(route=p.stem, **audit_segments(read_segments(p), args.gap_m, args.grade_limit)) for p in files]
    if args.json:
        print(json.dumps(rows, indent=2, allow_nan=False))
    else:
        for r in rows:
            print(f"{r['route']} | {r['points']} points | {r['segments']} segments | "
                  f"{r['gaps']} gaps | max step {r['maxStepM']:.1f} m | "
                  f"peak grade {100*r['maxAbsGrade']:.1f}% | {r['steepSamples']} steep samples")
        print(f'{len(rows)} tracks inspected. GPX continuity does not verify road surfaces or bridges.')
    if args.assert_continuous and any(r['segments'] != 1 or r['points'] < 2 or r['invalid']
                                      or r['missingElevation'] or r['gaps'] or r['steepSamples'] for r in rows):
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
