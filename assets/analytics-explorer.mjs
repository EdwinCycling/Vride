/** Legacy OrangeStats Explorer/Snake scoring over explicitly supplied synthetic
 * abstract tile IDs. This module intentionally contains NO GPS->tile mapping,
 * reverse-geocode, local/database persistence, user-route or Strava API input.
 * Geo integration is gated. Tiles are integer indices of a nominal 0.05-degree
 * grid, NOT latitude/longitude values or an absolute location. */
export const SYNTHETIC_TILE_SOURCE='synthetic-tile-ids';
export const LEGACY_TILE_SPACING_DEGREES=0.05;
// Integer tenths eliminate accumulated fractional score rounding error.
const SOLO=[210,130,80,50,30,20,10,1],GROUP=[130,80,50,30,20,10,1,1];
export const LEGACY_EXPLORER_RULES=Object.freeze(SOLO.map((value,i)=>Object.freeze({priorVisits:i===7?'7+':i,soloPoints:value/10,groupPoints:GROUP[i]/10})));
const MAX_TILE_INDEX=1000000,MAX_RIDE_TILES=100000,MAX_TOTAL_TILES=500000,MAX_RIDES=100000,MAX_SEQUENCE_TILE_INPUT=2000000;
function ownSynthetic(sourceKind){if(sourceKind!==SYNTHETIC_TILE_SOURCE)throw Error('Only explicitly supplied synthetic tile IDs are allowed');}
function parseTile(id){if(typeof id!=='string')throw TypeError('Invalid synthetic tile ID');const m=/^T:(0|-?[1-9]\d{0,6}):(0|-?[1-9]\d{0,6})$/.exec(id);if(!m)throw TypeError('Invalid synthetic tile ID');const row=Number(m[1]),col=Number(m[2]);if(Math.abs(row)>MAX_TILE_INDEX||Math.abs(col)>MAX_TILE_INDEX)throw RangeError('Synthetic tile ID outside supported grid');return [row,col];}
function tileset(ids,limit){if(!Array.isArray(ids)||ids.length>limit)throw RangeError('Synthetic tile list invalid or too large');const out=new Set();for(const id of ids){parseTile(id);out.add(id);}return out;}
function groupRule(size){if(size==null)return null;if(!Number.isSafeInteger(size)||size<1)throw RangeError('Invalid recorded group size');return size===1?SOLO:GROUP;}
function validateVisits(prior){if(!(prior instanceof Map))throw TypeError('Prior visits must be a Map');if(prior.size>MAX_TOTAL_TILES)throw RangeError('Prior tile count exceeds limit');const result=new Map();for(const [id,count] of prior){parseTile(id);if(!Number.isSafeInteger(count)||count<1||count>=Number.MAX_SAFE_INTEGER)throw RangeError('Invalid tile visit count');result.set(id,count);}return result;}
function scoreAndUpdate(tileSet,groupSize,visits){const rule=groupRule(groupSize);let newTiles=0,pointsTenths=0;
 for(const id of tileSet){const previous=visits.get(id)??0;if(previous===0){newTiles++;if(visits.size>=MAX_TOTAL_TILES)throw RangeError('Synthetic visited tile capacity exceeded');}if(previous>=Number.MAX_SAFE_INTEGER)throw RangeError('Tile visit count overflow');if(rule)pointsTenths+=rule[Math.min(previous,7)];visits.set(id,previous+1);}
 const scoringStatus=tileSet.size===0?'no-tile-data':rule?'scored':'unknown-group-size';return {totalUniqueTiles:tileSet.size,newTiles,points:scoringStatus==='scored'?pointsTenths/10:null,pointsTenths:scoringStatus==='scored'?pointsTenths:null,scoringStatus};
}
export function scoreExplorerRide({tileIds,groupSize,priorVisits=new Map(),sourceKind}={}){ownSynthetic(sourceKind);const set=tileset(tileIds,MAX_RIDE_TILES),nextVisits=validateVisits(priorVisits),row=scoreAndUpdate(set,groupSize,nextVisits);return {...row,nextVisits,scoreVersion:'OrangeStats-legacy-grid-0.05-abstract',sourceKind};}
/** Recompute chronologically. One explicit sequence number per synthetic ride
 * avoids claiming time order from ambiguous dates, and duplicate ride IDs or
 * sequence numbers are rejected rather than scored twice. */
export function scoreExplorerSequence(rides,{sourceKind}={}){ownSynthetic(sourceKind);if(!Array.isArray(rides)||rides.length>MAX_RIDES)throw RangeError('Synthetic ride sequence invalid or too large');const ids=new Set(),positions=new Set(),sorted=[],visits=new Map();let totalInput=0;
 for(const r of rides){if(typeof r?.id!=='string'||!r.id.trim()||r.id.length>120)throw TypeError('Invalid synthetic ride ID');if(ids.has(r.id))throw Error('Duplicate ride ID in synthetic Explorer sequence');ids.add(r.id);if(!Number.isSafeInteger(r.sequence)||r.sequence<0)throw RangeError('Invalid synthetic ride sequence');if(positions.has(r.sequence))throw Error('Duplicate sequence position');positions.add(r.sequence);if(!Array.isArray(r.tileIds))throw TypeError('Synthetic ride tile IDs must be an array');totalInput+=r.tileIds.length;if(totalInput>MAX_SEQUENCE_TILE_INPUT)throw RangeError('Synthetic sequence tile input exceeds limit');sorted.push({id:r.id,sequence:r.sequence,groupSize:r.groupSize,tileIds:r.tileIds});}
 sorted.sort((a,b)=>a.sequence-b.sequence);const results=[];let knownTenths=0,unscoredRides=0,scoredRides=0;
 for(const r of sorted){const t=tileset(r.tileIds,MAX_RIDE_TILES),x=scoreAndUpdate(t,r.groupSize,visits);if(x.pointsTenths===null)unscoredRides++;else{knownTenths+=x.pointsTenths;scoredRides++;}results.push({id:r.id,sequence:r.sequence,groupSize:r.groupSize??null,...x,cumulativeUniqueTiles:visits.size,cumulativeKnownPoints:knownTenths/10});}
 return {sourceKind,scoreVersion:'OrangeStats-legacy-grid-0.05-abstract',rides:results,visits,totalUniqueTiles:visits.size,knownPoints:scoredRides?knownTenths/10:null,totalPoints:scoredRides&&!unscoredRides?knownTenths/10:null,scoredRides,unscoredRides};
}
/** Iterative four-neighbor connected-components. Unlike old indexOf>0,
 * membership uses Set, so index zero participates. No diagonal connections.
 * Equal largest components tie on lexicographically smallest tile ID. */
export function connectedLegacyTiles(tileIds,{wrapLongitude=false}={}){const visited=tileset(tileIds,MAX_TOTAL_TILES),remaining=new Set(visited),componentSizes=[];let largest=[],largestMin=null;
 for(const seed of visited){if(!remaining.has(seed))continue;remaining.delete(seed);const queue=[seed];let min=seed;
   for(let head=0;head<queue.length;head++){const id=queue[head], [r,c]=parseTile(id);if(id<min)min=id;const west=wrapLongitude&&c===-3600?3599:c-1,east=wrapLongitude&&c===3599?-3600:c+1;for(const n of [`T:${r-1}:${c}`,`T:${r+1}:${c}`,`T:${r}:${west}`,`T:${r}:${east}`]){if(remaining.delete(n))queue.push(n);}}
   componentSizes.push(queue.length);if(queue.length>largest.length||queue.length===largest.length&&(largestMin===null||min<largestMin)){largest=queue;largestMin=min;}
 }
 return {grid:'cardinal-0.05-degree-spacing',uniqueTiles:visited.size,componentCount:componentSizes.length,componentSizes:componentSizes.sort((a,b)=>b-a),largestSize:largest.length,largestTileIds:largest.sort()};
}
export function largestSnake(tileIds,{sourceKind}={}){ownSynthetic(sourceKind);return {...connectedLegacyTiles(tileIds),sourceKind,grid:'abstract-cardinal-0.05-degree-spacing'};}
