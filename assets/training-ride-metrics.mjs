const nonnegative=value=>Number.isFinite(value)&&value>=0;

/** Derive cycling metrics only from the same complete, observed ride analysis. */
export function deriveRideTrainingMetrics(analysis,source={}){
 const complete=analysis?.method==='vride-measured-rolling30-fourth-power-v1'&&
  analysis.status==='complete'&&Number.isInteger(analysis.activeDurationSeconds)&&
  analysis.activeDurationSeconds>0&&analysis.measuredSeconds===analysis.activeDurationSeconds;
 const value=key=>complete&&nonnegative(analysis[key])?analysis[key]:null;
 const averagePowerWatts=value('averagePowerWatts'),normalizedPowerWatts=value('normalizedPowerWatts');
 const heart=source.provenance?.method==='vride-measured-observed-second-v2'&&
  source.provenance.finalized===true&&source.provenance.completeForDailyLoad===true?
  source.sensorSummary?.heartRate:null;
 const heartRateBpm=complete&&heart?.measuredSeconds===analysis.activeDurationSeconds&&
  Number.isFinite(heart.observedMean)&&heart.observedMean>0?heart.observedMean:null;
 return {
  averagePowerWatts,normalizedPowerWatts,heartRateBpm,workKj:value('workKj'),
  intensityFactor:value('intensityFactor'),trainingLoad:value('trainingLoad'),
  variabilityIndex:normalizedPowerWatts!==null&&averagePowerWatts>0?normalizedPowerWatts/averagePowerWatts:null,
  efficiencyFactor:normalizedPowerWatts!==null&&heartRateBpm!==null?normalizedPowerWatts/heartRateBpm:null
 };
}
