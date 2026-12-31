import json,pathlib,sys,math
base,candidate=map(pathlib.Path,sys.argv[1:3])
def compare(a,b,name,tol=.00005):
 if isinstance(a,(int,float)) and not isinstance(a,bool) and isinstance(b,(int,float)):
  assert math.isfinite(a) and math.isfinite(b) and abs(a-b)<=tol,(name,a,b)
 elif isinstance(a,dict):
  assert a.keys()==b.keys(),(name,a.keys(),b.keys())
  for k in a:compare(a[k],b[k],name+'.'+k,tol)
 elif isinstance(a,list):
  assert len(a)==len(b),(name,len(a),len(b))
  for i,(x,y) in enumerate(zip(a,b)):compare(x,y,name+str(i),tol)
 else:assert a==b,(name,a,b)
for d in 'FR':
 a=json.loads((base/f'{d}-proof.json').read_text());b=json.loads((candidate/f'{d}-proof.json').read_text())
 assert a['completed'] and b['completed'];assert a['mode']=='baseline' and b['mode']=='candidate'
 assert len(a['frames'])==len(b['frames']) in (4,6)
 additions=set();bench=None;n=0
 for old,new in zip(a['frames'],b['frames']):
  for key in ['target','detail','rd','anchor','station','offset','nearest','camera','length','ascent','rows']:
   compare(old[key],new[key],d+': '+key)
  prev={x['id']:x for x in old['items']};now={x['id']:x for x in new['items']}
  assert prev.keys()<=now.keys()
  for k,v in prev.items(): compare(v,now[k],d+': owner '+k)
  delta=set(now)-set(prev);assert all(now[k]['type'] in ('mailbox','posterColumn') for k in delta);additions|=delta
  assert len(delta)==new['stats']['additionalAccepted']
  assert new['matches'] and new['matches'][0]['visible'] and new['projected']['inside']
  if new['target']['type']=='bench':
   compare(old['item'],new['item'],d+': bench source')
   compare(old['matches'][0]['matrix'],new['matches'][0]['matrix'],d+': bench actual transform')
   compare(old['ground'],new['ground'],d+': bench native ground')
   assert old['matches'][0]['triangles']==408 and new['matches'][0]['triangles']==488
   bench=new['item']['id']
  else:
   assert old['item'] is None and new['item']['id']==new['target']['id']
   assert new['target']['id'] in delta
  n+=len(new['rows'])
 print(json.dumps({'direction':d,'matchedFrames':len(a['frames']),'matchedRoadSamples':n,'oldSourceOwnersPreserved':len(prev),'newNativeSources':len(additions),'benchSourceId':bench,'nativeImageReviewRequired':True}))
