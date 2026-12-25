// Review-only measured deck comparison. Never imported by product runtime.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const BRIDGE='troncon_de_route.2307460';
const SOURCE_HASH='82c8871d2d07d74572e2eb1769705018003fded8ee50cc738a7a040ba580914a';
const require=(ok,message)=>{if(!ok)throw new Error(message)};
export function deriveObservedBridgeDeckCandidate(evidence){
 require(evidence?.status==='source-support-review-no-activation'&&evidence?.sourceRoadUnchanged===true,'source proof missing');
 const b=evidence.bridgeGates.find(x=>x.id===BRIDGE);
 require(b?.samples?.length===12&&b.bridgeStructure.sourceXYZExactlyAgrees,'insufficient mapped deck evidence');
 const samples=b.samples.map(s=>{
  const d=s.deck,spreadM=d.p90ZM-d.p10ZM;
  require(Number.isFinite(s.stationM)&&Number.isFinite(s.roadZM)&&Number.isFinite(d.medianZM)&&d.points>=20&&spreadM>=0&&spreadM<=.3,'insufficient classified deck points or dispersion');
  return {stationM:s.stationM,originalRoadZM:s.roadZM,proposedDeckZM:d.medianZM,deltaM:d.medianZM-s.roadZM,deckPointCount:d.points,p10ZM:d.p10ZM,p90ZM:d.p90ZM,p10p90SpreadM:spreadM};
 });
 require(samples[0].stationM===b.fromM&&samples.at(-1).stationM===b.toM,'insufficient span coverage');
 const steps=samples.slice(1).map((p,i)=>{const a=samples[i],d=p.stationM-a.stationM;require(d>0&&d<=2.01,'insufficient measured station coverage');return {fromM:a.stationM,toM:p.stationM,observedLocalSlopePercent:100*(p.proposedDeckZM-a.proposedDeckZM)/d,deltaChangeM:p.deltaM-a.deltaM};});
 require(samples.every(p=>p.deltaM<-1.5),'independent deck residual does not consistently exceed source precision');
 require(steps.every(s=>Math.abs(s.deltaChangeM)<=.1&&Math.abs(s.observedLocalSlopePercent)<=8),'measured profile has discontinuity');
 const approach=b.transitionObservations.map(p=>({stationM:p.stationM,originalRoadZM:p.roadZM,classifiedDeckMedianZM:p.deck.medianZM,classifiedDeckPointCount:p.deck.points,classifiedGroundMedianZM:p.ground.medianZM,classifiedGroundPointCount:p.ground.points,proposedCorrectionZM:null}));
 // Deliberately fail stitching: adjacent, uncorrected road retains original Z. No
 // invented ramp and no class2 terrain-to-asphalt substitution even if smooth.
 return {schema:'vride.real-road-observed-deck-candidate.v1',id:'telegraphe-2307460-observed-deck-only',status:'HOLD-observed-deck-only-no-runtime',bridgeId:BRIDGE,sourceEvidenceSha256:SOURCE_HASH,sourceRoadUnchanged:true,runtimeEligible:false,trainerEligible:false,interpolationOrExtrapolationPermitted:false,
   confidence:{coverageStations:samples.length,minimumDeckPointCount:Math.min(...samples.map(s=>s.deckPointCount)),maximumP10P90SpreadM:Math.max(...samples.map(s=>s.p10p90SpreadM)),observedSlopeRangePercent:[Math.min(...steps.map(s=>s.observedLocalSlopePercent)),Math.max(...steps.map(s=>s.observedLocalSlopePercent))],maxAbsoluteAdjacentDeltaChangeM:Math.max(...steps.map(s=>Math.abs(s.deltaChangeM)))},
   proposedDeckSamples:samples,observedLocalSteps:steps,approachObservationsOnly:approach,transitionGate:{passed:false,startAbsoluteJoinDifferenceM:Math.abs(samples[0].deltaM),endAbsoluteJoinDifferenceM:Math.abs(samples.at(-1).deltaM),reason:'Original road outside mapped bridge stays intact. A direct replacement would jump about two metres at both joins; independent class17 extends into approaches but continuous asphalt alignment is not yet demonstrated. No class2 ground substitution or invented transition ramp.'},
   holdOtherFeatures:['2307579: incomplete start deck observation, residual within original source-Z precision','2309837: incomplete coverage and mixed residual','2309859: incomplete coverage and unresolved positive residual','2309936: no class17 deck observations','5594m at-grade: class2 height disagreement without asphalt evidence'],requiredBeforeActivation:['Independent approach road-surface and XY alignment evidence; no artificial discontinuities.','Actual supported bridge geometry and clearance, native F/R verification.','Review separately derived profile, no original road edits; trainer grade only after source acceptance.']};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [, ,input,output]=process.argv;require(input&&output,'Usage: node tools/derive-telegraphe-bridge-deck-candidate.mjs <evidence.json> <candidate.json>');
 const bytes=readFileSync(input);require(createHash('sha256').update(bytes).digest('hex')===SOURCE_HASH,'source evidence changed; review first');writeFileSync(output,JSON.stringify(deriveObservedBridgeDeckCandidate(JSON.parse(bytes)),null,2)+'\n');
}
