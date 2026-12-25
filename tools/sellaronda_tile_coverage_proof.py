"""Bounded official tile index coverage only; not a road-Z claim."""
import argparse,hashlib,json,pathlib
from pyproj import Transformer
from shapely.geometry import LineString,Point,shape
from shapely.ops import substring,transform,unary_union

def run(raw,out):
 c=json.loads((out/'sellaronda-candidate.json').read_text());source=json.loads((out/'sellaronda-osm-source.json').read_text());route=c['directions']['counterclockwise'];nodes={n['id']:n for n in source['elements'] if n['type']=='node'};t=Transformer.from_crs(4326,25832,always_xy=True);loc={i:t.transform(nodes[i]['lon'],nodes[i]['lat']) for i in route['nodeIds']};line=LineString([loc[i] for i in route['nodeIds']]); start=line.project(Point(loc[263277976]));end=line.project(Point(loc[3564946399]));approach=substring(line,start,end)
 name='tn-full-ring-laz-index.json'; rawindex=json.loads((raw/name).read_text());assert rawindex['numberReturned']==rawindex['numberMatched']==168;hits=[];cover=[];for_approach=[]
 for feat in rawindex['features']:
  g=shape(feat['geometry']);l=g.intersection(line);a=g.intersection(approach)
  if l.length>.1:
   spans=[[round(min(st),3),round(max(st),3)] for h in (l.geoms if hasattr(l,'geoms') else [l]) if h.geom_type=='LineString' and h.length>0 for st in [[line.project(Point(h.coords[0])),line.project(Point(h.coords[-1]))]]]; key=feat['properties']['n_tavola'];hits.append({'tile':key,'bounds':list(g.bounds),'ringIntersectionM':round(l.length,3),'projectedSpans':spans});cover.append(g)
   if a.length>.1:for_approach.append({'tile':key,'approachIntersectionM':round(a.length,3),'downloadedAndReviewed':key in ('5h715051520','5h715551520')})
 covered=line.intersection(unary_union(cover)).length;approachcovered=approach.intersection(unary_union(cover)).length;assert abs(approach.length-approachcovered)<.01
 bz=[]
 for f in ('bz-dolomiti-coverage.json','bz-solar-coverage.json'):
  d=json.loads((raw/f).read_text());area=unary_union([transform(t.transform,shape(e['geometry']).buffer(0)) for e in d['features']]);bz.append({'source':f,'coveragePolygonRingIntersectionM':round(line.intersection(area).length,3),'sha256':hashlib.sha256((raw/f).read_bytes()).hexdigest(),'pointCloudDownloaded':False})
 obj={'status':'local-review-only-coverage-index-not-measurement','license':'CC BY 4.0, Provincia Autonoma di Trento / Servizio Geologico, LAZ tile index; derived original OSM station spans ODbL 1.0; Bolzano coverage polygon metrics CC0','indexUrl':'https://siat.provincia.tn.it/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=stem%3Ainqlid2014_laz&outputFormat=application%2Fjson&srsName=EPSG%3A25832&bbox=710390%2C5150480%2C722620%2C5160360%2CEPSG%3A25832&maxFeatures=650','indexSha256':hashlib.sha256((raw/name).read_bytes()).hexdigest(),'indexMatches':rawindex['numberMatched'],'projectedRingM':round(line.length,3),'patTileIndexCoveredRingM':round(covered,3),'patTileIndexIntersectionCount':len(hits),'ringTileSpans':sorted(hits,key=lambda h:min(x for pair in h['projectedSpans'] for x in pair)),'pordoiWestApproach':{'startOsmNode':263277976,'endOsmNode':3564946399,'projectedStationStart':round(start,3),'projectedStationEnd':round(end,3),'lengthM':round(approach.length,3),'patIndexedLengthM':round(approachcovered,3),'tileCount':len(for_approach),'downloadedTileCount':sum(x['downloadedAndReviewed'] for x in for_approach),'remainingTileNames':[x['tile'] for x in for_approach if not x['downloadedAndReviewed']],'tiles':for_approach},'bolzanoCoveragePolygonsOnly':bz,'warning':'Index/footprint overlap is source availability only; no road-Z, not all tiles actually acquired or visually reviewed; Veneto unavailable; no arbitrary download paths/tokens exported.'}
 (out/'sellaronda-pat-laz-coverage-index.json').write_text(json.dumps(obj,ensure_ascii=True,indent=2)+'\n');print('PAT indexed coverage',covered, 'ring',line.length,'Pordoi approach',approach.length,'tiles',len(for_approach),'remaining',obj['pordoiWestApproach']['remainingTileNames'])
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--raw',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();run(a.raw,a.out)
