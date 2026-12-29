"""Shared Albula OSM routing and classification helpers."""
import heapq
import math

from pyproj import Transformer

# Larger than the rendered corridor so complete ways and multipolygons can be read.
BBOX = (9.48, 46.49, 10.04, 46.78)
ANCHORS = {
    'surava': ('Surava', 9.590, 46.660),
    'filisur': ('Filisur', 9.681, 46.676),
    'bergun': ('Bergün', 9.746, 46.627),
    'preda': ('Preda', 9.775, 46.587),
    'pass': ('Albulapass', 9.838, 46.583),
    'la-punt': ('La Punt Chamues-ch', 9.923, 46.577),
}
RAIL_ANCHORS = [('filisur', 9.682, 46.673), ('bergun', 9.748, 46.624),
                ('preda', 9.774, 46.587)]
TO_LV95 = Transformer.from_crs(4326, 2056, always_xy=True)


def road_allowed(t):
    return (t.get('highway') in {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'}
            and t.get('bicycle') not in {'no', 'private'}
            and t.get('access') not in {'no', 'private'}
            and t.get('motorroad') != 'yes')


def road_directions(t):
    direction = t.get('oneway:bicycle', t.get('oneway', 'yes' if t.get('junction') == 'roundabout' else 'no'))
    return (direction != '-1', direction not in {'yes', '1', 'true'})


def classify(t):
    if t.get('building') and t['building'] != 'no':
        return 'building'
    n = t.get('natural')
    u = t.get('landuse')
    if n == 'water' or u == 'reservoir' or t.get('water'):
        return 'water'
    if n == 'wood' or u == 'forest':
        return 'forest'
    if n in {'bare_rock', 'scree', 'glacier', 'scrub', 'grassland', 'heath'}:
        return {'grassland': 'meadow', 'heath': 'scrub'}.get(n, n)
    if u in {'meadow', 'grass', 'farmland', 'orchard'}:
        return 'meadow' if u in {'meadow', 'grass'} else 'farmland'
    if t.get('waterway') in {'river', 'stream'}:
        return 'stream'
    return None


def shortest(nodes, ways, start, end, rail=False):
    adjacency = {}
    factors = {'primary': 1, 'secondary': 1, 'tertiary': 1.08,
               'unclassified': 1.2, 'residential': 1.5, 'living_street': 1.8}
    for way in ways:
        t = way['tags']
        if rail:
            forward, backward, factor = True, True, 1
        else:
            forward, backward = road_directions(t)
            factor = factors[t['highway']]
        for a, b in zip(way['nodes'], way['nodes'][1:]):
            distance = math.dist(nodes[a], nodes[b])
            if not distance:
                continue
            if forward:
                adjacency.setdefault(a, []).append((b, distance * factor, way['id']))
            if backward:
                adjacency.setdefault(b, []).append((a, distance * factor, way['id']))
    costs, previous, queue = {start: 0}, {}, [(0, start)]
    while queue:
        cost, a = heapq.heappop(queue)
        if cost != costs[a]:
            continue
        if a == end:
            break
        for b, weight, wid in adjacency.get(a, []):
            value = cost + weight
            if value < costs.get(b, math.inf):
                costs[b] = value
                previous[b] = (a, wid)
                heapq.heappush(queue, (value, b))
    if end not in costs:
        raise ValueError(f'No connected {"rail" if rail else "road"} path {start} to {end}')
    result, current = [], end
    while current != start:
        prev, wid = previous[current]
        result.append((prev, current, wid))
        current = prev
    return list(reversed(result))


def closest(nodes, ways, lon, lat):
    x, y = TO_LV95.transform(lon, lat)
    candidates = {n for w in ways for n in w['nodes']}
    node = min(candidates, key=lambda n: math.dist(nodes[n], (x, y)))
    distance = math.dist(nodes[node], (x, y))
    if distance > 1200:
        raise ValueError(f'Anchor is {distance:.0f} m from network')
    return node

