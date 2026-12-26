import json,numpy as np,base64,pathlib,subprocess,hashlib
r=pathlib.Path('.').resolve();repo=r.parent/'vride-reverse-ascent-20261226';sha='e32eb4a3f3642008fe72b06b00c451896a65dbcc';files=['assets/simulated-routes/coast.json','assets/beta-route-packages/coast/manifest.json','assets/beta-route-packages/coast/source-attribution.json','assets/simulated-routes/index.json'];
for f in files:
 p=subprocess.run(['git','-C',str(repo),'show',sha+':'+f],capture_output=True,check=True);(r/pathlib.Path(f).name).write_bytes(p.stdout);print(f,hashlib.sha256(p.stdout).hexdigest())
