"""Independent observed approach and bridge-deck samples; not a new ride profile."""
import argparse, hashlib, json
from pathlib import Path
import numpy as np


def main():
    p=argparse.ArgumentParser();p.add_argument('source_folder',type=Path);p.add_argument('topology',type=Path);p.add_argument('output',type=Path);a=p.parse_args();r=a.source_folder
    topo=json.loads(a.topology.read_text());edges=topo['orientations'][0]['edges'];jobs=json.loads((r/'galibier7132-jobs.json').read_text())+[json.loads((r/'galibier7132-copc-job.json').read_text())]
    for job in jobs:assert hashlib.sha256((r/job['file']).read_bytes()).hexdigest()==job['sha256']
    point=np.load(r/'galibier7132-copc.npz');x,y,z,c=[point[k] for k in ('x','y','z','classification')]
    grid=np.fromfile(r/'galibier7132-fine-mnt.bil32',dtype='<f4').reshape(130,105);assert np.isfinite(grid).all()
    def measurement(m,cls):
        e=next(e for e in edges if e['fromM']<=m<=e['toM']); p=np.array(e['sourceCoordinates']);q=[float(np.interp(m,p[:,0],p[:,i])) for i in range(1,5)]
        zz=z[((x-q[0])**2+(y-q[1])**2<=.8**2)&(c==cls)]
        return {'stationM':m,'edgeId':e['id'],'originalInterpolatedZ':round(q[2],4),'class':cls,'pointCount':int(len(zz)),'observedMedianZ':round(float(np.median(zz)),4),'p90MinusP10M':round(float(np.quantile(zz,.9)-np.quantile(zz,.1)),4),'fineGroundM':round(float(grid[int(6455980-q[1]),int(q[0]-968675)]),4),'residualM':round(float(np.median(zz))-q[2],4)}
    obs=[measurement(m,17 if 7112<=m<=7124 else 2) for m in range(7080,7179,2)];assert all(o['pointCount']>=40 and o['p90MinusP10M']<=.14 for o in obs)
    seam=next(s for s in topo['orientations'][0]['unresolvedZSeams'] if abs(s['stationM']-7132.617605042458)<.0001)
    m=measurement(seam['stationM'],2);grades=[100*(b['observedMedianZ']-a['observedMedianZ'])/2 for a,b in zip(obs,obs[1:])]
    result={'schema':'vride-public-source-observed-corridor-v1','status':'HOLD','publicCatalogue':False,'trainerEligible':False,'sourceRoadUnchanged':True,'topologySha256':hashlib.sha256(a.topology.read_bytes()).hexdigest(),'sourceJobs':jobs,'seamOriginal':seam,'seamObserved':m,'fineMntFinitePixels':int(grid.size),'measurementRadiusM':.8,'observationStepM':2,'observations':obs,'observedAdjacentStationGradeRangePct':[round(min(grades),3),round(max(grades),3)],'independentBridge':{'structureId':'construction_lineaire.118418','roadEdgeId':'troncon_de_route.2310324','nearbySeparateFootbridge':'construction_lineaire.895788','underDeckClearanceVerified':False},'holds':['observed class2 may include other surfaces; current ortho and 2024 ortho corroborate road corridor','exact end joins and remaining route seams unverified','class17 samples confirm top, not bridge support or underdeck clearance','full native route verification not performed']}
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':main()
