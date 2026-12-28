"""Package reviewed derived terrain for the Vride runtime. Never copies raw IGN rasters."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

MODULES = ('study-model.mjs', 'world-adapter.mjs', 'world-scene.mjs', 'world-install.mjs',
           'world-catalogue.mjs', 'ride-scene.mjs', 'french-architecture.mjs',
           'context-scene.mjs', 'horizon-scene.mjs', 'road-curve.mjs', 'road-markers.mjs', 'surface-materials.mjs', 'terrain-style.mjs', 'ventoux-sky.mjs')


def write_json(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')


def apply_building_survey(data, survey):
    if survey.get('schema')!='vride.ventoux.bdtopo.v1' or survey.get('source')!='IGN BD TOPO V3, Licence Ouverte 2.0':
        raise ValueError('Missing IGN building provenance')
    for feature in data['features']:
        if feature['kind']=='building' and feature.get('osmId') in survey['buildings']:
            feature['ign']=survey['buildings'][feature['osmId']]
    data['buildingSurvey']={k:v for k,v in survey.items() if k!='buildings'}


def package_runtime(study, compiled, context, horizon, ortho, materials, output):
    study, compiled, context, horizon, ortho, materials, output = map(Path, (study, compiled, context, horizon, ortho, materials, output))
    if output.exists():
        raise ValueError('Output exists. Choose a new directory.')
    data = json.loads((compiled / 'compiled.json').read_text(encoding='utf-8'))
    terrain = data.get('terrain', {})
    if data.get('schema') != 'vride.ventoux.compiled.v1' or terrain.get('source') != 'IGN LiDAR HD MNT, Licence Ouverte 2.0':
        raise ValueError('Only compiled IGN terrain can be packaged')
    if terrain.get('sourceResolutionMeters') != .5 or not terrain.get('tiles'):
        raise ValueError('Missing IGN provenance')
    plan = json.loads((study / 'tile-plan.json').read_text(encoding='utf-8'))['tiles']
    expected = {t['id']: t['bounds'] for t in plan}
    actual = {t['id']: t['bounds'] for t in terrain['tiles']}
    if len(expected) != len(plan) or len(actual) != len(terrain['tiles']) or actual != expected:
        raise ValueError('Incomplete or mismatched IGN corridor')
    terrain['requiredTileIds'] = sorted(expected)
    terrain['coverage'] = 'complete corridor'
    context_meta = json.loads((context / 'terrain.json').read_text(encoding='utf-8'))
    if context_meta.get('validFraction') != 1 or context_meta.get('schema') != 'vride.ventoux.context.v1':
        raise ValueError('Full context terrain is required')
    if hashlib.sha256((context / 'terrain.u16').read_bytes()).hexdigest() != context_meta['sha256']:
        raise ValueError('Context checksum mismatch')
    horizon_meta = json.loads((horizon / 'terrain.json').read_text(encoding='utf-8'))
    if (horizon_meta.get('schema') != 'vride.ventoux.context.v1' or
        horizon_meta.get('stepMeters') != 200 or horizon_meta.get('validFraction', 0) < .8 or
        horizon_meta.get('verticalDatum') != 'EGM96' or
        hashlib.sha256((horizon / 'terrain.u16').read_bytes()).hexdigest() != horizon_meta['sha256']):
        raise ValueError('Invalid distant horizon')
    for tile in terrain['tiles']:
        if not tile.get('sourceSha256') or not tile.get('sourceFilename'):
            raise ValueError('Missing tile provenance')
        path = compiled / 'tiles' / (tile['id'] + '.u16')
        n = 1000 // terrain['stepMeters'] + 1
        if path.stat().st_size != n * n * 2:
            raise ValueError('Invalid tile: ' + tile['id'])
    ortho_meta=json.loads((ortho/'manifest.json').read_text(encoding='utf-8'))
    if ortho_meta.get('schema')!='vride.ventoux.ortho.v1' or ortho_meta.get('source')!='IGN BD ORTHO, Licence Ouverte 2.0':
        raise ValueError('Missing orthophoto provenance')
    ortho_tiles={t['id']:t for t in ortho_meta['tiles']}
    if set(ortho_tiles)!={t['id'] for t in terrain['tiles']}:
        raise ValueError('Incomplete orthophoto coverage')
    for tile in ortho_tiles.values():
        if hashlib.sha256((ortho/(tile['id']+'.webp')).read_bytes()).hexdigest()!=tile['sha256']:
            raise ValueError('Orthophoto checksum mismatch: '+tile['id'])
    material_meta=json.loads((materials/'manifest.json').read_text(encoding='utf-8'))
    if material_meta.get('schema')!='vride.ventoux.materials.v1' or not material_meta.get('files'):
        raise ValueError('Missing CC0 material provenance')
    for entry in material_meta['files']:
        if entry['license']!='CC0-1.0' or hashlib.sha256((materials/entry['file']).read_bytes()).hexdigest()!=entry['sha256']:
            raise ValueError('Material checksum mismatch: '+entry['file'])
    survey=json.loads((study/'building-survey.json').read_text(encoding='utf-8'))
    apply_building_survey(data,survey)
    output.mkdir(parents=True)
    for name in MODULES:
        shutil.copy2(study / name, output / name)
    shutil.copy2(study / 'NOTICE.md', output / 'NOTICE.md')
    # The ODbL source offer includes the underlying geographic database.
    shutil.copy2(study / 'source.json', output / 'source.json')
    shutil.copy2(study / 'roadside.json', output / 'roadside.json')
    shutil.copy2(study / 'building-survey.json', output / 'building-survey.json')
    shutil.copytree(materials,output/'textures')
    shutil.copytree(study / 'models', output / 'models')
    shutil.copytree(context, output / 'context')
    shutil.copytree(horizon, output / 'horizon')
    shutil.copytree(compiled / 'tiles', output / 'compiled' / 'tiles')
    (output/'ortho').mkdir()
    for tile in ortho_tiles.values():shutil.copy2(ortho/(tile['id']+'.webp'),output/'ortho'/(tile['id']+'.webp'))
    data['ortho']=ortho_meta
    write_json(output / 'compiled' / 'compiled.json', data)
    # The world catalogue needs geometry and profiles without loading buildings or tiles.
    network = {k: data[k] for k in ('schema', 'origin', 'nodes', 'anchors', 'itineraries')}
    network['terrain'] = {'source': terrain['source'], 'sourceResolutionMeters': .5,
                          'coverage': terrain['coverage'], 'requiredTileIds': terrain['requiredTileIds'],
                          'tiles': [{k: t[k] for k in ('id', 'bounds', 'sourceSha256', 'sourceFilename')}
                                    for t in terrain['tiles']]}
    edge_keys = ('id', 'from', 'to', 'lengthMeters', 'points', 'elevationProfile',
                 'sourceElevationProfile', 'allowedDirections', 'osmWayIds')
    network['edges'] = [{k: e[k] for k in edge_keys if k in e} for e in data['edges']]
    (output / 'network.mjs').write_text('export const VENTOUX_NETWORK=' +
        json.dumps(network, separators=(',', ':'), ensure_ascii=False) + ';\n', encoding='utf-8')
    files = []
    for path in sorted(p for p in output.rglob('*') if p.is_file()):
        raw = path.read_bytes()
        files.append({'path': path.relative_to(output).as_posix(), 'bytes': len(raw),
                      'sha256': hashlib.sha256(raw).hexdigest()})
    write_json(output / 'manifest.json', {'schema': 'vride.ventoux.runtime.v1', 'files': files,
        'sources': ['IGN LiDAR HD MNT, Licence Ouverte 2.0', 'IGN BD TOPO V3, Licence Ouverte 2.0',
                    'IGN BD ORTHO, Licence Ouverte 2.0', 'Poly Haven materials, CC0 1.0', 'OpenStreetMap contributors, ODbL 1.0',
                    'Mapzen Terrain Tiles via AWS, source attribution in context/terrain.json and horizon/terrain.json']})
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for name in ('study', 'compiled', 'context', 'horizon', 'ortho', 'materials', 'output'):
        parser.add_argument('--' + name, required=True)
    args = parser.parse_args()
    print(package_runtime(args.study, args.compiled, args.context, args.horizon, args.ortho, args.materials, args.output))
