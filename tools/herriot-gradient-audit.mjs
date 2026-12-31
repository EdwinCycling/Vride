import {HERRIOT_EDGES} from '../assets/james-herriot-world.mjs';
import {createElevationProfileSampler} from '../assets/world-route-runtime.js';

// Central ten-metre grades, evaluated every metre in both physical directions.
// This measures the interpolated elevation actually used by the route, not only
// the sampled control-point secants. Endpoints are clipped to the edge length.
export function measureHerriotGrades(edge, direction = 1) {
  const sample = createElevationProfileSampler(edge.elevationProfile);
  const thresholds = [10, 12, 15], length = edge.lengthMeters;
  const totals = thresholds.map(() => ({meters:0,longestMeters:0,run:0}));
  let peak = -Infinity;
  for (let m = 0; m < length; m++) {
    const a = Math.max(0,m-5), b = Math.min(length,m+5);
    const grade = direction*100*(sample(b)-sample(a))/(b-a);
    peak = Math.max(peak,grade);
    thresholds.forEach((t,i) => {
      const x=totals[i];
      if (grade>t+.001) { x.meters++; x.run++; x.longestMeters=Math.max(x.longestMeters,x.run); }
      else x.run=0;
    });
  }
  return {peakPercent:Number(peak.toFixed(2)),thresholds:Object.fromEntries(thresholds.map((t,i)=>[t,{meters:totals[i].meters,longestMeters:totals[i].longestMeters}]))};
}

if (process.argv[1]?.endsWith('herriot-gradient-audit.mjs')) for (const edge of HERRIOT_EDGES) {
  const delta=edge.elevationProfile.at(-1)[1]-edge.elevationProfile[0][1];
  console.log(JSON.stringify({id:edge.id,lengthMeters:Math.round(edge.lengthMeters),elevationDeltaMeters:Number(delta.toFixed(2)),
    minimumAdditionalMetersAt10Percent:Math.max(0,Math.ceil(Math.abs(delta)/.1-edge.lengthMeters)),
    forward:measureHerriotGrades(edge),reverse:measureHerriotGrades(edge,-1)}));
}
