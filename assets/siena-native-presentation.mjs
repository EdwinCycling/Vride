// Native route metadata is derived from the complete source centerline. The
// ETA samples are intentionally coarser; normalize cumulative climbing only,
// not the timed estimate, so warmup and progress agree with the route card.
export function sienaNativeAscentPlan(plan,ascent){if(!plan||!Number.isFinite(ascent)||ascent<=0||!Number.isFinite(plan.lapAscentMeters)||plan.lapAscentMeters<=0||!Array.isArray(plan.stations))return plan;const scale=ascent/plan.lapAscentMeters;return {...plan,lapAscentMeters:ascent,ascentMeters:ascent*plan.laps,stations:plan.stations.map(s=>({...s,ascent:s.ascent*scale}))};}
// All profile rises remain available in climb HUD and timing. They are NOT
// fifty-four separate official KOMs requiring banners and continuous crowd.
// Dress a few prominent rises, spaced along the route, retaining native IDs.
export function sienaRaceDecorationClimbs(climbs,length){const minGap=8000,candidates=climbs.filter(c=>Number.isFinite(c.summitMeters)&&c.summitMeters>1500&&c.summitMeters<length-1500&&c.ascentMeters>=60&&c.lengthMeters>=650).sort((a,b)=>b.ascentMeters-a.ascentMeters||a.summitMeters-b.summitMeters),accepted=[];for(const c of candidates){if(accepted.every(a=>Math.abs(a.summitMeters-c.summitMeters)>=minGap))accepted.push(c);if(accepted.length>=Math.max(1,Math.min(7,Math.floor(length/14000))))break;}return accepted.sort((a,b)=>a.summitMeters-b.summitMeters);}
// Land use retains the original parcel identity; seasonal art uses plausible
// Tuscan green/ochre fields rather than multiplying every parcel by brown grass.
export function sienaParcelTint(mapped,x,z){const keys={forest:[0x657e4c,0x59744a],orchard:[0x939e60,0x90956b],vineyard:[0xaa9b6b,0x87945d],farmland:[0x99a76a,0xb7ad78,0x9ca46c,0xb8a675],meadow:[0x95ac72,0x8e9f64],urban:[0xa49b85],water:[0x627d80],building:[0x9d7152]};let hash=2166136261;for(const c of String(mapped?.id??'unmapped'))hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;const palette=keys[mapped?.kind]??[0x97a46c],a=(hash%314)/100,pattern=.035*Math.cos((x*Math.cos(a)+z*Math.sin(a))*.19);return {color:palette[hash%palette.length],shade:.91+.055*Math.sin(x*.008+z*.003)+.04*Math.cos(z*.022)+pattern};}
