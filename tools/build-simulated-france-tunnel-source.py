"""Build compact public IGN/OSM tunnel overlap packet from downloaded source audit files.
No network calls, payment, private GPS or source elevations. See docs for source queries.
"""
import argparse,hashlib,json,pathlib
p=argparse.ArgumentParser();p.add_argument('--ign',type=pathlib.Path,required=True);p.add_argument('--osm-audit',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);args=p.parse_args()
ign_bytes=args.ign.read_bytes();osm_bytes=args.osm_audit.read_bytes();src=json.loads(ign_bytes);osm=json.loads(osm_bytes);idx={f['id']:f for f in src['features']}
select={1357007:'24385206',1365805:'61497929',1368411:'54396765',2313056:'19338523',10285443:'23370609',10285784:'277830528',16229621:'371921475',16751015:'371921475'}
rows=[]
for rec in osm:
 n=int(rec['ign'].split('.')[-1]);wid=select.get(n)
 if not wid:continue
 f=idx[rec['ign']];m=next(x for x in rec['matches'] if x['id']==wid)
 assert m['tags'].get('tunnel')=='yes' and m['tags'].get('access') not in ['no','destination','private'];assert m['tags'].get('highway') in ['primary','secondary'];assert f['properties']['position_par_rapport_au_sol']=='-1'
 rows.append(dict(ignFeature=rec['ign'],ignId=rec['stable'],ignRef=rec['ref'],ignUpdated=f['properties'].get('date_modification'),ignLine=[[round(p[0],3),round(p[1],3)] for p in f['geometry']['coordinates']],osmWay=wid,osmVersion=int(m['version']),osmName=m['tags']['name'],osmRef=m['tags'].get('ref'),osmTunnel=m['tags']['tunnel'],osmAccess=m['tags'].get('access'),osmLine=[[round(p[0],3),round(p[1],3)] for p in m['points']],osmSource=rec['bbox'],osmWayVersionSource=f"https://api.openstreetmap.org/api/0.6/way/{wid}/{m['version']}",osmOverlap=round(m['overlap'],3)))
assert len(rows)==len(select) and {int(r['ignFeature'].split('.')[-1]) for r in rows}==set(select)
out={'schema':'vride.sim-france-tunnel-overlap.v1','sourceDate':'2026-12-26','sourceCrs':'EPSG:2154','visualOnly':True,'sourceRoadSupport':False,'sourceElevationsImported':False,'ignSource':'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3%3Atroncon_de_route&CQL_FILTER=BBOX%28geometrie%2C934000%2C6439000%2C975000%2C6479000%2C%27EPSG%3A2154%27%29+AND+position_par_rapport_au_sol+%3D+%27-1%27&OUTPUTFORMAT=application%2Fjson&SRSNAME=EPSG%3A2154&COUNT=1000','ignCount':len(src['features']),'ignResponseNormalizedSha256':hashlib.sha256(ign_bytes).hexdigest(),'osmAuditProjectionSha256':hashlib.sha256(osm_bytes).hexdigest(),'ignLicense':'IGN BD TOPO, Licence Ouverte 2.0','ignLicenseUrl':'https://www.etalab.gouv.fr/licence-ouverte-open-licence/','osmLicense':'OpenStreetMap contributors, ODbL 1.0','osmLicenseUrl':'https://www.openstreetmap.org/copyright','excluded':[{'ign':'troncon_de_route.16751014','reason':'Old Chambon tunnel coincides with OSM closed or destination-only ancient ways; not a verified active road tunnel.'}],'tunnels':rows}
args.out.write_text('// Public source-based XY overlap only. No source road elevation or physical support.\nexport const SIMULATED_FRANCE_TUNNEL_SOURCE='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8');print('Wrote',len(rows),'compact source overlaps',args.out)
