import pathlib,json,hashlib,base64,zlib,struct,numpy as np
w=pathlib.Path(__file__).resolve().parents[1];p=w/'assets/beta-route-packages/sellaronda';m=json.loads((p/'manifest.json').read_text(encoding="utf-8"));assert m['schema']=='vride.route-beta-preview.v1' and m['publicSafeVisualOnly'] and not any(m['gates'].values());assert set(r['direction'] for r in m['routes'])=={'forward','reverse'} and len(m['previews'])==10
for direction in ['forward','reverse']:
 full=next(r for r in m['routes'] if r['direction']==direction and r['kind']=='full');segments=[r for r in m['routes'] if r['direction']==direction and r['kind']=='segment'];assert len(segments)==4 and abs(sum(r['distanceMeters'] for r in segments)-full['distanceMeters'])<.05;assert all(i in {w['id'] for w in m['previews']} for r in segments for i in r['previewIds'])
for win in m['previews']:
 assert win['status']=='visual';size=0
 for d in win['assets']:
  f=p/d['url'];assert f.resolve().is_relative_to(p.resolve());b=f.read_bytes();assert len(b)==d['byteLength'] and hashlib.sha256(b).hexdigest()==d['sha256'];size+=len(b)
 assert size==win['byteLength'] and size<=8*1024*1024;print(win['id'],size)
for id in ['pordoi1330','pordoi280']:
 a=json.loads((p/(id+'.json')).read_text(encoding="utf-8"));assert not a['roadPhysicsEnabled'] and not a['fullPavementWidthKnown'] and len(a['candidatePoseCenters'])==a['finiteLengthM']+1 and a['sourceHeldOutside']==30860
 for v in a['parts'].values():assert len(zlib.decompress(base64.b64decode(v['positions'])))==v['vertexCount']*12 and v['sourceToRenderFloat32MaxErrorM']<.0002
r=json.loads((p/'ring-landscape.json').read_text(encoding="utf-8"));assert r['roadZ'] is None and not r['roadPhysicsEnabled'] and r['sourceDateMaskCounts']['0']==0 and len(r['groundContextSampleStations'])==2581
s=json.loads((p/'pordoi1330-scenery.json').read_text(encoding='utf-8'));lc=s['landcover'];station=s['cableway'];assert not s['roadZChanged'] and not station['currentHeightConfirmed'] and not station['currentRoofShapeSurveyed'];assert len(lc['points'])==970 and len({q['sourcePolygonId'] for q in lc['points']})>1;classes={'conifer':'bosco','dwarf-pine':'boschi bassi','scrub':'arbusteti','rock':'rocce nude, falesie, rupi, affioramenti'};assert all(q['sourceClass']==classes[q['kind']] and q['roadClearanceM']>=lc['roadClearanceMinimumM'] and np.isfinite([q['x'],q['y'],q['z']]).all() for q in lc['points']);assert str(station['featureId'])=='112220' and abs(station['footprintAreaM2']-869.65577)<.001 and station['historicRoofPointsClass6']==5049;assert 'engine-leafy-normal-512.jpg' in {a['url'] for d in m['previews'] if d['id']=='pordoi1330' for a in d['assets']}
assert (p/'osm-source-offer.json').exists();print('Package verified, source scenery separation intact; no runtime ride/trainer gates')

# BZ detailed windows are part of the full actual route cards only; terrain/source arrays are exactly the native geometry.
def decode_source_array(q):
 if isinstance(q,str):return zlib.decompress(base64.b64decode(q))
 assert q['codec']=='xor32' and q['stride'] in (1,3)
 u=np.frombuffer(zlib.decompress(base64.b64decode(q['data'])),dtype='<u4').copy();s=q['stride']
 for i in range(s):u[i::s]=np.bitwise_xor.accumulate(u[i::s])
 return u.tobytes()
for id in ['bz-east-detail','bz-west-detail']:
 assert all((id in r['previewIds'])==(r['kind']=='full') for r in m['routes'])
 for far in [False,True]:
  a=json.loads((p/(id+('-far-context.json' if far else '.json'))).read_text(encoding='utf-8'));assert a['roadZ'] is None and not a['roadPhysicsEnabled'] and not a['publicActivation'];h=hashlib.sha256();n=0
  for q in a['farChunks' if far else 'chunks']:
   for key,expected in [('positions',q['vertexCount']*12),('indices',q['triangleCount']*12)]:
    b=decode_source_array(q[key]);assert len(b)==expected;h.update(struct.pack('<I',len(b)));h.update(b);n+=1
  if far:assert a['sourceShapePreserved'] and len(a['sourceBoundaryVerticalDifferenceMPercentiles'])==6
  else:
   assert a['sourceRoadDeckZ'] is None and a['sourceBoundaryDiscrepancyHold'] and a['originalNativeNearGeometryUnchanged'] and a['portablePublicSafeVisualOnly']
   for q in a['buildingMaterials']:
    for key,expected in [('wallPositions',q['wallVertices']*12),('roofPositions',q['roofVertices']*12)]:
     b=decode_source_array(q[key]);assert len(b)==expected;h.update(struct.pack('<I',len(b)));h.update(b);n+=1
  assert n==a['exactNativeBinaryArrayCount'] and h.hexdigest()==a['exactNativeBinaryMeshSha256']
print('BZ source-only terrain arrays verified byte-for-byte; no full ride or trainer activation')
