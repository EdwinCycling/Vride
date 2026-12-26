/** Convert the private z17 derived index to the map's bounds format. */
export function ownerHeatmapCells(aggregates){
 const cells=new Map();
 for(const aggregate of aggregates){
  if(aggregate?.heatmap?.zoom!==17||!Array.isArray(aggregate.heatmap.cells))continue;
  for(const c of aggregate.heatmap.cells){
   if(!Number.isInteger(c.x)||!Number.isInteger(c.y)||c.x<0||c.y<0||c.x>=131072||c.y>=131072||!Number.isFinite(c.intensity)||c.intensity<=0)continue;
   const key=c.y*131072+c.x,old=cells.get(key);
   if(old)old.count+=c.intensity;else cells.set(key,{x:c.x,y:c.y,count:c.intensity});
  }
 }
 const lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/131072)))*180/Math.PI;
 const lon=x=>x/131072*360-180;
 return [...cells.values()].map(({x,y,count})=>({bounds:[[lat(y+1),lon(x)],[lat(y),lon(x+1)]],count}));
}

export function ownerHeatmapCoverage(aggregates){
 return aggregates.reduce((a,{coverage:c={}})=>({gpsRides:a.gpsRides+(c.gpsRides||0),indexedRides:a.indexedRides+(c.indexedRides||0),
  missingIndices:a.missingIndices+(c.missingIndices||0),changedDuringRead:a.changedDuringRead+(c.changedDuringRead||0)}),
  {gpsRides:0,indexedRides:0,missingIndices:0,changedDuringRead:0});
}
