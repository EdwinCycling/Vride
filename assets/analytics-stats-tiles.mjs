/** StatsHunters-style Explorer on synthetic slippy-map tile IDs only.
 * Separate from OrangeStats legacy nominal 0.05-degree grid; this is zoom 14
 * Web Mercator with 2^14 x 2^14 finite integer tiles. Source definitions:
 * https://www.statshunters.com/faq-10-what-are-explorer-tiles
 * https://blog.veloviewer.com/veloviewer-explorer-score-and-max-square/
 * No GPS conversion, source account data, persistence or network. A future
 * owner-approved location pipeline is explicitly outside this module's scope.
 * Cardinal touching and no wrap across anti-meridian are vRide definitions;
 * exact StatsHunters edge behavior was not verified. */
export const STATS_TILE_SOURCE='synthetic-statshunters-z14-tiles';
export const STATS_TILE_ZOOM=14,STATS_TILE_WIDTH=2**STATS_TILE_ZOOM;
const W=STATS_TILE_WIDTH,MAX_TILES=500000,MAX_RIDES=100000,MAX_SEQUENCE_INPUT=2000000;
const GRID=Object.freeze({projection:'Web Mercator',zoom:STATS_TILE_ZOOM,width:W,height:W,wrapX:false,neighborMode:'cardinal-four',idScheme:'Z14:x:y'});
function synthetic(sourceKind){if(sourceKind!==STATS_TILE_SOURCE)throw Error('Explicit synthetic StatsHunters-style z14 tile IDs required');}
function parseTile(id){if(typeof id!=='string')throw TypeError('Invalid z14 tile ID');const m=/^Z14:(0|[1-9]\d{0,4}):(0|[1-9]\d{0,4})$/.exec(id);if(!m)throw TypeError('Invalid z14 tile ID');const x=Number(m[1]),y=Number(m[2]);if(x>=W||y>=W)throw RangeError('z14 tile ID outside grid');return y*W+x;}
const toId=k=>`Z14:${k%W}:${Math.floor(k/W)}`;
function makeSet(ids,limit=MAX_TILES){if(!Array.isArray(ids)||ids.length>limit)throw RangeError('Synthetic z14 tile list invalid or too large');return new Set(ids.map(parseTile));}
function neighbors(k){const x=k%W,y=Math.floor(k/W),out=[];if(x>0)out.push(k-1);if(x<W-1)out.push(k+1);if(y>0)out.push(k-W);if(y<W-1)out.push(k+W);return out;}
function components(keys){const remaining=new Set(keys),sizes=[];let best=[],bestMin=null;
 for(const seed of keys){if(!remaining.delete(seed))continue;const queue=[seed];let min=seed;for(let i=0;i<queue.length;i++){const k=queue[i];if(k<min)min=k;for(const n of neighbors(k))if(remaining.delete(n))queue.push(n);}sizes.push(queue.length);if(queue.length>best.length||queue.length===best.length&&(bestMin===null||min<bestMin)){best=queue;bestMin=min;}}
 return {size:best.length,tileIds:best.sort((a,b)=>a-b).map(toId),componentCount:sizes.length,componentSizes:sizes.sort((a,b)=>b-a)};
}
function squareAndRuns(keys){const ordered=[...keys].sort((a,b)=>a-b);let prevRow=new Map(),row=new Map(),yNow=-2,prevX=-2,rowStartX=0,rowRun=0,rowCount=0,maxRowTileCount=0,maxColumnTileCount=0;const cols=new Map();let bestSide=0,bestTopLeft=null,squareTies=0,bestRow={length:0,startTileId:null,endTileId:null},bestCol={length:0,startTileId:null,endTileId:null};
 for(const k of ordered){const x=k%W,y=Math.floor(k/W);if(y!==yNow){maxRowTileCount=Math.max(maxRowTileCount,rowCount);prevRow=y===yNow+1?row:new Map();row=new Map();yNow=y;prevX=-2;rowRun=0;rowCount=0;}
   rowCount++;if(x===prevX+1)rowRun++;else{rowRun=1;rowStartX=x;}prevX=x;const rowStart=y*W+rowStartX;if(rowRun>bestRow.length){bestRow={length:rowRun,startTileId:toId(rowStart),endTileId:toId(k)};}
   const last=cols.get(x),run=last&&last.lastY===y-1?last.run+1:1,startY=run>1?last.startY:y,count=(last?.count??0)+1;cols.set(x,{lastY:y,run,startY,count});maxColumnTileCount=Math.max(maxColumnTileCount,count);if(run>bestCol.length){bestCol={length:run,startTileId:toId(startY*W+x),endTileId:toId(k)};}
   // Sparse maximal-square DP: a filled square ending at (x,y) extends
   // only when the previous row, previous column and diagonal all exist.
   const side=1+Math.min(prevRow.get(x)??0,row.get(x-1)??0,prevRow.get(x-1)??0);row.set(x,side);const topLeft=(y-side+1)*W+(x-side+1);
   if(side>bestSide){bestSide=side;bestTopLeft=topLeft;squareTies=1;}else if(side===bestSide){squareTies++;if(topLeft<bestTopLeft)bestTopLeft=topLeft;}
 }
 maxRowTileCount=Math.max(maxRowTileCount,rowCount);
 return {maxSquare:{sideLength:bestSide,area:bestSide*bestSide,topLeftTileId:bestTopLeft===null?null:toId(bestTopLeft),bottomRightTileId:bestTopLeft===null?null:toId(bestTopLeft+(bestSide-1)*(W+1)),tieCount:squareTies},maxRowRun:bestRow,maxColumnRun:bestCol,maxRowTileCount,maxColumnTileCount};
}
function analyzeKeys(keys,sourceKind){const clusterKeys=new Set();let singleTileCount=0;for(const k of keys){const adjacent=neighbors(k),present=adjacent.filter(n=>keys.has(n)).length;if(present===0)singleTileCount++;if(adjacent.length===4&&present===4)clusterKeys.add(k);}
 return {sourceKind,grid:GRID,hasObservedTiles:keys.size>0,uniqueTiles:keys.size,clusterEligibleCount:clusterKeys.size,clusterTileIds:[...clusterKeys].sort((a,b)=>a-b).map(toId),maxCluster:components(clusterKeys),maxTouching:components(keys),singleTileCount,...squareAndRuns(keys),definition:{cluster:'cardinal connected components of visited tiles with all four neighbors visited',maxSquare:'largest fully filled axis-aligned square',maxTouching:'vRide cardinal connected components of all visited tiles; edge behavior provisional',rowColumn:'longest contiguous row/column and separately total visited in one row/column'}};
}
export function analyzeStatsTiles(tileIds,{sourceKind}={}){synthetic(sourceKind);return analyzeKeys(makeSet(tileIds),sourceKind);}
/** Compute unique/new per ride under supplied chronological synthetic sequence.
 * Retain only safe tile IDs/counts, never coordinates or route polylines. */
export function analyzeStatsTileSequence(rides,{sourceKind}={}){synthetic(sourceKind);if(!Array.isArray(rides)||rides.length>MAX_RIDES)throw RangeError('Synthetic ride sequence invalid or too large');const ids=new Set(),positions=new Set(),sorted=[],seen=new Set(),visits=new Map();let totalInput=0;
 for(const r of rides){if(typeof r?.id!=='string'||!r.id.trim()||r.id.length>120)throw TypeError('Invalid synthetic ride ID');if(ids.has(r.id))throw Error('Duplicate ride ID in synthetic tile sequence');ids.add(r.id);if(!Number.isSafeInteger(r.sequence)||r.sequence<0)throw RangeError('Invalid synthetic sequence');if(positions.has(r.sequence))throw Error('Duplicate sequence position');positions.add(r.sequence);if(!Array.isArray(r.tileIds))throw TypeError('Expected synthetic tile ID array');totalInput+=r.tileIds.length;if(totalInput>MAX_SEQUENCE_INPUT)throw RangeError('Synthetic tile sequence input exceeds limit');sorted.push({id:r.id,sequence:r.sequence,tileIds:r.tileIds});}
 sorted.sort((a,b)=>a.sequence-b.sequence);const results=[];
 for(const r of sorted){const keys=makeSet(r.tileIds),newIds=[];for(const key of keys){const id=toId(key);if(!seen.has(key)){if(seen.size>=MAX_TILES)throw RangeError('Synthetic union tile limit exceeded');seen.add(key);newIds.push(id);}visits.set(id,(visits.get(id)??0)+1);}results.push({id:r.id,sequence:r.sequence,activityTiles:keys.size,newTiles:newIds.length,newTileIds:newIds.sort((a,b)=>parseTile(a)-parseTile(b)),cumulativeUniqueTiles:seen.size,hasObservedTiles:keys.size>0});}
 return {sourceKind,rides:results,visits,stats:analyzeKeys(seen,sourceKind)};
}
/** Synthetic square planner: compare the chosen axis-aligned square with
 * observed tile IDs; do not generate or suggest a real-world GPS route. */
export function planStatsSquare(tileIds,{sourceKind,topLeftTileId,sideLength}={}){synthetic(sourceKind);const keys=makeSet(tileIds),start=parseTile(topLeftTileId),x=start%W,y=Math.floor(start/W);if(!Number.isSafeInteger(sideLength)||sideLength<1||sideLength*sideLength>MAX_TILES||x+sideLength>W||y+sideLength>W)throw RangeError('Square outside supported synthetic grid or capacity');const visitedTileIds=[],missingTileIds=[];for(let row=y;row<y+sideLength;row++)for(let col=x;col<x+sideLength;col++){const key=row*W+col;(keys.has(key)?visitedTileIds:missingTileIds).push(toId(key));}return {sourceKind,grid:GRID,topLeftTileId,sideLength,area:sideLength**2,visitedCount:visitedTileIds.length,missingCount:missingTileIds.length,visitedTileIds,missingTileIds,completionPct:visitedTileIds.length/(sideLength**2)*100,complete:missingTileIds.length===0};}
/** Noncommitting synthetic route preview given explicit tile IDs only. */
export function previewStatsTileRide(existingTileIds,prospectiveTileIds,{sourceKind}={}){synthetic(sourceKind);const before=makeSet(existingTileIds),route=makeSet(prospectiveTileIds),union=new Set(before),newKeys=[];for(const k of route)if(!union.has(k)){if(union.size>=MAX_TILES)throw RangeError('Synthetic union tile limit exceeded');union.add(k);newKeys.push(k);}const current=analyzeKeys(before,sourceKind),projected=analyzeKeys(union,sourceKind);return {sourceKind,committed:false,activityTiles:route.size,newTileIds:newKeys.sort((a,b)=>a-b).map(toId),newTiles:newKeys.length,current,projected,delta:{uniqueTiles:projected.uniqueTiles-current.uniqueTiles,squareSide:projected.maxSquare.sideLength-current.maxSquare.sideLength,clusterSize:projected.maxCluster.size-current.maxCluster.size,touchingSize:projected.maxTouching.size-current.maxTouching.size}};}
