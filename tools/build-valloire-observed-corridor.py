"""Reproduce the observed Valloire top-of-road corridor; no replacement profile."""
import argparse, hashlib, json
from pathlib import Path
import numpy as np


def main():
    p=argparse.ArgumentParser(); p.add_argument('source_folder',type=Path); p.add_argument('topology',type=Path); p.add_argument('output',type=Path); args=p.parse_args()
    r=args.source_folder; topo=json.loads(args.topology.read_text()); edges=topo['orientations'][0]['edges']
    job=json.loads((r/'valloire-seam-copc-job.json').read_text()); raw=r/job['snapshot']
    assert hashlib.sha256(raw.read_bytes()).hexdigest()==job['sha256']
    a=np.load(raw); x,y,z,c=[a[k] for k in ('x','y','z','classification')]
    def measure(m,cls):
        e=next(e for e in edges if e['fromM']<=m<=e['toM']); p=np.array(e['sourceCoordinates']); q=[float(np.interp(m,p[:,0],p[:,i])) for i in range(1,5)]
        zz=z[((x-q[0])**2+(y-q[1])**2<=.8**2)&(c==cls)]
        return {'stationM':m,'edgeId':e['id'],'originalInterpolatedZ':round(q[2],4),'class':cls,'pointCount':int(len(zz)),'observedMedianZ':round(float(np.median(zz)),4),'p90MinusP10M':round(float(np.quantile(zz,.9)-np.quantile(zz,.1)),4),'residualM':round(float(np.median(zz))-q[2],4)}
    observations=[measure(m,17 if 5460<=m<=5478 else 2) for m in range(5418,5495,2)]
    assert all(o['pointCount']>=29 and o['p90MinusP10M']<=.21 for o in observations)
    derived_grades=[100*(b['observedMedianZ']-a['observedMedianZ'])/(b['stationM']-a['stationM']) for a,b in zip(observations,observations[1:])]
    seam=next(s for s in topo['orientations'][0]['unresolvedZSeams'] if abs(s['stationM']-5444.513574910182)<.0001)
    # Hydro is fictive centreline, not a measured underdeck point. Maintain as separate evidence.
    jobs=json.loads((r/'valloire-seam-jobs.json').read_text())+json.loads((r/'valloire-structure-jobs.json').read_text())+[job]
    for s in jobs:
        f=s.get('file',s.get('snapshot','valloire-seam-lidar-index.json'))
        assert hashlib.sha256((r/f).read_bytes()).hexdigest()==s['sha256']
    order=r/'valloire-arrete-2026.pdf'
    result={'schema':'vride-public-source-observed-corridor-v1','status':'HOLD','publicCatalogue':False,'trainerEligible':False,'sourceRoadUnchanged':True,'topologySha256':hashlib.sha256(args.topology.read_bytes()).hexdigest(),'sourceJobs':jobs,'seamOriginal':seam,'measurementRadiusM':.8,'observationStepM':2,'observations':observations,'observedAdjacentStationGradeRangePct':[round(min(derived_grades),3),round(max(derived_grades),3)],'independentBridge':{'name':'Pont de la Borge','structureId':'construction_lineaire.912962','roadEdgeId':'troncon_de_route.2310188','hydroId':'troncon_hydrographique.2748651','hydroName':'la Valloirette','hydroFictiveCentreline':True,'underDeckClearanceVerified':False},'municipalAccess':{'url':'https://www.mairie-valloire.fr/InfoliveDocuments/004-2026_arrete_permanent_stationnement_circulation.pdf','sha256':hashlib.sha256(order.read_bytes()).hexdigest(),'signedDate':'2026-01-21','section':'5.6 pp20-21; 5.9 p23; 5.10 and 6 p24','directionEvidenceMatchesReverseLocalEdges':True,'temporaryEventClosuresPossible':True,'currentOutdoorAccessVerified':False},'holds':['observed class2 may include different surfaces; imagery corridor corroborates paved path but local vehicle and shadow require care','model only independently observed top-of-road stations; never overwrite original source','exact ends join not confirmed','underdeck supporting terrain and structure clearance unverified','remaining route source seams and raised structures unverified','native F/R route verification not performed']}
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
if __name__=='__main__':main()
