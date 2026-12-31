"""Derive six contiguous physically screened public Kadaster LoD2.2 rowhouses.
Input is the existing attributed urban source archive; no raw source is shipped.
Only fully hidden party-wall triangles and fully internal support edges are omitted.
"""
import argparse,hashlib,json,math,pathlib
from shapely.geometry import Polygon,LineString
from shapely.ops import unary_union
P=argparse.ArgumentParser();P.add_argument('archive',type=pathlib.Path);P.add_argument('--out',type=pathlib.Path,default=pathlib.Path('assets/simulated-coast-scheveningen-exact-row-source.mjs'));a=P.parse_args();r=a.archive/'urban-exact-buildings';raw=(r/'havens.json').read_bytes();j=json.loads(raw);manifest=json.loads((r/'manifest.json').read_text());sha=hashlib.sha256(raw).hexdigest();assert sha==next(x['sha256'] for x in manifest['regions'] if x['region']=='havens')
U=a.archive/'urban-pdok-source';um=json.loads((U/'manifest-HOLD.json').read_text());tile=next(t for t in um['tiles'] if t['tile']=='76000_456000');assert hashlib.sha256((U/'76000_456000.zip').read_bytes()).hexdigest()==tile['sha256'];O=(69096.518,446702.9515);wanted={'NL.IMBAG.Pand.0518100001630'+i+'-0' for i in ['441','444','447','450','453','456']};models=[];footprints=[]
for m in sorted(j['models'],key=lambda x:x['id']):
 if m['id'] not in wanted:continue
 assert m['sourceTile']=='76000_456000' and m['sourceLoD']=='2.2' and m['sourceRMSEM']<=.6 and m['directAHN6PerimeterSupports']>=4 and m['originalSourceCoordinatesUnchanged'];ground=[v for t,k in zip(m['_tri'],m['_mat']) if k==0 for v in t];base=min(v[1] for v in ground);p=unary_union([Polygon([(v[0]+O[0],O[1]-v[2]) for v in t]) for t,k in zip(m['_tri'],m['_mat']) if k==0]);assert p.geom_type=='Polygon' and p.is_valid;footprints.append(p);cx,cz=p.centroid.coords[0];bx,bz,ex,ez=p.bounds
 def V(v):return [round(v[0]+O[0]-cx,4),round(v[1]-base,4),round(v[2]-O[1]+cz,4)]
 wall=[z for t,k in zip(m['_tri'],m['_mat']) if k==1 for v in t for z in V(v)];roof=[z for t,k in zip(m['_tri'],m['_mat']) if k==2 for v in t for z in V(v)];edges=[];gv={(round(v[0]+O[0],6),round(O[1]-v[2],6)):v for v in ground}
 for ring in [p.exterior,*p.interiors]:
  for x,y in zip(list(ring.coords),list(ring.coords)[1:]):
   def nearest(q):
    z=min(gv,key=lambda x:math.dist(q,x));assert math.dist(q,z)<.006;return V(gv[z])
   edges.append([nearest(x),nearest(y)])
 assert wall and roof and edges and len(wall)%9==0 and len(roof)%9==0;rh=roof[1::3];rt='slanted' if max(rh)-min(rh)>.8 else 'flat';models.append({'id':m['id'],'originRD':[round(cx,4),round(cz,4)],'bboxRD':[round(bx,4),round(bz,4),round(ex,4),round(ez,4)],'wall':wall,'roof':roof,'foundationEdges':edges,'roofType':rt,'sourceAreaM2':round(p.area,4),'sourceLoD':'2.2','sourceRMSEM':m['sourceRMSEM'],'directAHN6PerimeterSupports':m['directAHN6PerimeterSupports'],'duplicateBGTIds':m['duplicateBGTIds'],'sourceFootprintRD':[[round(e,4),round(n,4)] for e,n in p.exterior.coords]})
assert len(models)==6;u=unary_union(footprints);assert sum(q.area for q in footprints)-u.area<.001
# Shared wall screening: full projected edge must remain on the adjoining source
# boundary; never cut a visible face or reconstruct missing masonry. Keep upper
# party-wall faces wherever the neighbor roof could reveal them. 0.20m margin
# covers the runtime maximum allowed adjoining virtual lift step (0.15m).
def shared(i,pts):
 x,y=max(((x,y) for x in pts for y in pts),key=lambda q:math.dist(*q));line=LineString([x,y]);
 if line.length<.05:return []
 return [k for k,q in enumerate(footprints) if k!=i and line.difference(q.boundary.buffer(.015)).length<.015]
for i,m in enumerate(models):
 cx,cz=m['originRD'];world=lambda v:(cx+v[0],cz-v[2]);wall=m['wall'];kept=[];hidden=[];edges=[];internal=[]
 for n in range(0,len(wall),9):
  vs=[wall[n+k:n+k+3] for k in (0,3,6)];neighbors=shared(i,list(map(world,vs)));covered=next((k for k in neighbors if max(v[1] for v in vs)<=min(models[k]['roof'][1::3])-.20),None)
  if covered is None:kept+=wall[n:n+9]
  else:hidden.append({'triangle':n//9,'neighbor':models[covered]['id'],'marginM':round(min(models[covered]['roof'][1::3])-max(v[1] for v in vs),4)})
 for n,e in enumerate(m['foundationEdges']):
  neighbors=shared(i,list(map(world,e)))
  if neighbors:internal.append({'edge':n,'neighbor':models[neighbors[0]]['id']})
  else:edges.append(e)
 assert kept and edges;m['wall']=kept;m['foundationEdges']=edges;m['hiddenPartyWallTriangles']=hidden;m['internalFoundationEdges']=internal
obj={'schema':'vride.simulated-coast-city.v1','source':'Kadaster/PDOK 3D Basisvoorziening 2025 LoD2.2 exact archived relative solid meshes; no source absolute heights','attribution':'Kadaster/PDOK, 3D Basisvoorziening 2025, CC BY 4.0; relative building shapes, hidden party walls omitted, representative facade','license':'CC BY 4.0','licenseURL':'https://api.pdok.nl/kadaster/3d-basisvoorziening/ogc/v1','sourceSHA256':sha,'tileSHA256':tile['sha256'],'sourceTileURL':tile['url'],'regionOriginRD':[77852,456727],'routeIds':['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-hoeken-scheveningen','sim-coast-scheveningen-hoeken'],'models':models,'sourceUnionAreaM2':round(u.area,6),'maxPartyLiftStepM':.15}
a.out.write_text('// Attributed exact relative public PDOK LoD2.2 building faces, external finish representative.\nexport const COAST_SCHEVENINGEN_EXACT_ROW_SOURCE='+json.dumps(obj,separators=(',',':'))+';\n',encoding='utf-8');print('models',len(models),'union m2',u.area,'hidden wall triangles',sum(len(m['hiddenPartyWallTriangles']) for m in models),'internal foundation edges',sum(len(m['internalFoundationEdges']) for m in models))
