/** Distance-based lookup for a static polyline. Build once and reuse per frame. */
export function createPolylineSampler(points) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('At least two points required');
  const lengths = new Float64Array(points.length);
  for (let i=1; i<points.length; i++) lengths[i] = lengths[i-1] + Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]);
  const total=lengths[lengths.length-1];
  return ratio => {
    const target=total*Math.max(0,Math.min(1,Number(ratio)||0));
    let low=1, high=points.length-1;
    while(low<high) { const mid=(low+high)>>1; if(lengths[mid]<target) low=mid+1; else high=mid; }
    const start=points[low-1], end=points[low], span=lengths[low]-lengths[low-1];
    const t=span>1e-9 ? (target-lengths[low-1])/span : 0;
    return [start[0]+(end[0]-start[0])*t, start[1]+(end[1]-start[1])*t];
  };
}
export function worldRoadStep(kind) { return kind === 'trail' ? 1.25 : 2; }
function smoothRange(a,b,value) { const t=Math.max(0,Math.min(1,(value-a)/(b-a))); return t*t*(3-2*t); }
/** Art direction uses virtual altitude, not a claim about the real Stelvio snow line. */
export function worldAltitudeScenery(elevation) {
  const h=Number.isFinite(elevation)?elevation:0;
  return { treeDensity:1-smoothRange(300,1100,h), rock:smoothRange(400,1050,h), snow:smoothRange(800,1200,h) };
}
const SCENERY_PROFILES = Object.freeze({
  coastal: Object.freeze({ biome:'coastal', sampleStep:.018, shrubChance:.44, rockChance:.1, rockBoost:0, shrubSize:.72, rockSize:.9,
    shrubColor:[.45,.54,.31], rockColor:[.58,.52,.41], flowerChance:.12, flowerColor:[.95,.76,.32] }),
  canyon: Object.freeze({ biome:'canyon', sampleStep:.018, shrubChance:.14, rockChance:.39, rockBoost:0, shrubSize:.66, rockSize:1.25,
    shrubColor:[.43,.39,.25], rockColor:[.54,.37,.27], flowerChance:0, flowerColor:[.91,.73,.32] }),
  foothills: Object.freeze({ biome:'foothills', sampleStep:.018, shrubChance:.4, rockChance:.11, rockBoost:0, shrubSize:.78, rockSize:.88,
    shrubColor:[.35,.51,.29], rockColor:[.51,.48,.4], flowerChance:.1, flowerColor:[.91,.78,.35] }),
  forest: Object.freeze({ biome:'forest', sampleStep:.018, shrubChance:.5, rockChance:.12, rockBoost:0, shrubSize:.88, rockSize:.9,
    shrubColor:[.24,.4,.23], rockColor:[.43,.42,.37], flowerChance:.06, flowerColor:[.82,.72,.84] }),
  track: Object.freeze({ biome:'track', sampleStep:.018, shrubChance:.2, rockChance:.16, rockBoost:0, shrubSize:.7, rockSize:1.05,
    shrubColor:[.38,.49,.28], rockColor:[.52,.49,.41], flowerChance:.04, flowerColor:[.92,.79,.34] }),
  alpine: Object.freeze({ biome:'alpine', sampleStep:.0035, roadsideTreeLine:true, shrubChance:.22, rockChance:.3, rockBoost:.65, shrubSize:.68, rockSize:1.5,
    shrubColor:[.38,.46,.34], rockColor:[.52,.53,.53], flowerChance:0, flowerColor:[.9,.86,.72] }),
  alpineValley: Object.freeze({ biome:'alpine', sampleStep:.014, roadsideTreeLine:false, shrubChance:.2, rockChance:.24, rockBoost:.4, shrubSize:.7, rockSize:1.2,
    shrubColor:[.39,.47,.35], rockColor:[.52,.51,.48], flowerChance:.03, flowerColor:[.91,.78,.49] }),
  urban: Object.freeze({ biome:'urban', sampleStep:.018, shrubChance:.1, rockChance:.035, rockBoost:0, shrubSize:.62, rockSize:.7,
    shrubColor:[.37,.43,.31], rockColor:[.48,.47,.43], flowerChance:0, flowerColor:[.92,.75,.34] }),
  flanders: Object.freeze({ biome:'flanders', sampleStep:.012, shrubChance:.52, rockChance:.07, rockBoost:0, shrubSize:.82, rockSize:.78,
    shrubColor:[.36,.53,.27], rockColor:[.51,.49,.42], flowerChance:.24, flowerColor:[.98,.8,.28] }),
  borderlands: Object.freeze({ biome:'borderlands', sampleStep:.014, shrubChance:.43, rockChance:.16, rockBoost:0, shrubSize:.82, rockSize:1.05,
    shrubColor:[.3,.43,.25], rockColor:[.48,.44,.36], flowerChance:.08, flowerColor:[.78,.65,.9] }),
  tuscan: Object.freeze({ biome:'tuscan', sampleStep:.012, shrubChance:.4, rockChance:.15, rockBoost:0, shrubSize:.82, rockSize:1.05,
    shrubColor:[.52,.46,.25], rockColor:[.58,.44,.31], flowerChance:.18, flowerColor:[.96,.68,.3] }),
  countryside: Object.freeze({ biome:'countryside', sampleStep:.018, shrubChance:.36, rockChance:.11, rockBoost:0, shrubSize:.76, rockSize:.9,
    shrubColor:[.38,.5,.29], rockColor:[.51,.48,.4], flowerChance:.06, flowerColor:[.9,.76,.38] }),
  sand: Object.freeze({ biome:'sand', sampleStep:.018, shrubChance:0, rockChance:0, rockBoost:0, shrubSize:.7, rockSize:.9,
    shrubColor:[.45,.42,.29], rockColor:[.57,.48,.34], flowerChance:0, flowerColor:[.9,.76,.38] })
});
/** Route-aware roadside art direction. Geometry stays shared; only light vegetation changes by landscape. */
export function worldSceneryProfile(segment={}) {
  const key=`${segment.id||''} ${segment.kind||''} ${segment.landscape||''}`.toLowerCase();
  let name='countryside';
  if (segment.kind==='sand' || /sahara|deep sand|dunes/.test(key)) name='sand';
  else if (/leuven|urban|city/.test(key)) name='urban';
  else if (/flanders|vlaanderen/.test(key)) name='flanders';
  else if (/borderlands|border|grens/.test(key)) name='borderlands';
  else if (/pienza|toscana|tuscan/.test(key)) name='tuscan';
  else if (/stelvio-ai-climb|stelvio-ridge-continuation/.test(key)) name='alpine';
  else if (segment.id==='albula-world-approach') name='alpineValley';
  else if (/stelvio|high alps/.test(key)) name='alpineValley';
  else if (/windy|canyon|storm/.test(key)) name='canyon';
  else if (/coast|coastal|beach|cove/.test(key)) name='coastal';
  else if (/forest|woodland|pine hollow/.test(key) || segment.kind==='trail') name='forest';
  else if (/greenfell|hill country|foothill|rolling/.test(key)) name='foothills';
  else if (/track/.test(key)) name='track';
  else if (/alpine/.test(key)) name='foothills';
  return SCENERY_PROFILES[name];
}
/** A small bounded terrain tile is built off the ride loop and follows the rider. */
export function worldTerrainPatchConfig() {
  const halfSize=160, subdivisions=64;
  return {halfSize, subdivisions, spacing:halfSize*2/subdivisions, updateDistance:48, snap:24};
}
/** Keep seams hidden, leave the road clear and bound the offset of existing scenery. */
export function terrainPatchHeight(base, target, edgeDistance, closeToRoad) {
  const fade=smoothRange(0,35,edgeDistance);
  const detail=closeToRoad ? 0 : Math.max(0,Math.min(.25,target-base));
  return base + fade*(.025+detail);
}

/** Blend both elevated and sunken trail beds into the shared terrain. */
export function trailTerrainHeight(baseHeight, trailElevation, distanceMeters) {
  const t=Math.max(0,Math.min(1,(distanceMeters-18)/92));
  const blend=t*t*(3-2*t);
  return (trailElevation-.6)*(1-blend)+baseHeight*blend;
}
