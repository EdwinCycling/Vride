import json,pathlib
r=pathlib.Path('.');out={}
for d in ['northbound','southbound']:
 rows=json.load(open(r/f'{d}-coast-native-4m-pavement-rows-HOLD.json'));groups=[]
 for x in rows:
  if not groups or x['i']!=groups[-1][-1]['i']+1:groups.append([x])
  else:groups[-1].append(x)
 g=[dict(start=x[0]['s'],end=x[-1]['s'],length=x[-1]['s']-x[0]['s'],rows=len(x),surfaces=sorted({w['surface']for w in x}),surfaceChangeStations=[w['s']for i,w in enumerate(x)if i and w['surface']!=x[i-1]['surface']]) for x in groups if len(x)>=5];g.sort(key=lambda x:x['length'],reverse=True);out[d]=dict(groups=len(g),coveredM=sum(x['length']for x in g),longest=g[:30],mixedGroups=[x for x in g if len(x['surfaces'])>1]);print(d,out[d]['coveredM'],g[:12],flush=True)
(r/'coast-4m-continuous-path-groups-any-surface-HOLD.json').write_text(json.dumps(out,indent=2))
