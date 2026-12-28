import json, pathlib, urllib.request, urllib.parse

out=pathlib.Path('.ventoux-survey/out')
out.mkdir(parents=True,exist_ok=True)
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'VrideTerrainResearch/1.0 (open-data research)'})
    with urllib.request.urlopen(req,timeout=60) as r: return r.read()
report={}
for asset in ['stadium_limestone_gravel_floor','forrest_ground_01','old_stone_wall_03','asphalt_02']:
    try:
        info=json.loads(get('https://api.polyhaven.com/files/'+asset))
        report[asset]={'keys':list(info)}
        for channel in ['diff','nor_gl']:
            if channel not in info: continue
            data=info[channel].get('1k',{}).get('jpg') or info[channel].get('1k',{}).get('png')
            if data:
                url=data['url']; body=get(url)
                ext=url.rsplit('.',1)[-1]; (out/(asset+'-'+channel+'.'+ext)).write_bytes(body)
                report[asset][channel]={'url':url,'bytes':len(body)}
    except Exception as e: report[asset]={'error':str(e)}
try:
    params={'SERVICE':'WFS','VERSION':'2.0.0','REQUEST':'GetFeature','TYPENAMES':'BDTOPO_V3:batiment',
      'SRSNAME':'EPSG:2154','BBOX':'874000,6338000,875000,6339000,EPSG:2154',
      'OUTPUTFORMAT':'application/json','COUNT':'3'}
    url='https://data.geopf.fr/wfs/ows?'+urllib.parse.urlencode(params)
    raw=get(url); data=json.loads(raw); (out/'bdtopo-probe.json').write_bytes(raw)
    report['bdtopo']={'url':url,'count':len(data.get('features',[])),'sample':data.get('features',[{}])[0].get('properties',{})}
except Exception as e: report['bdtopo']={'error':str(e)}
(out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
