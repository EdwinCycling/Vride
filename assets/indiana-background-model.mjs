import {mergeStravaIndianaHistory,analyzeIndiana} from './analysis-indiana-model.mjs?v=4';

/** Build the session-only Strava tile index and baseline scores off the UI thread.
 * The feed contains only owner-authorized, privacy-filtered Strava polylines. */
export function buildStravaIndianaBackground({feed,summaries,untilDay,timezone}){
 const base={rides:[],coverage:{gpsRides:0,indexed:0,missing:0,unavailable:0},untilDay};
 const history=mergeStravaIndianaHistory(base,feed,summaries,{untilDay,timezone});
 const metadata=new Map(summaries.map(r=>[r.id,r]));
 const result=analyzeIndiana(history.rides,{start:'1900-01-01',end:untilDay,metadata});
 return {rides:history.rides,scores:result.rides.map(r=>({id:r.id,points:r.points,newTiles:r.newTiles})),
  scored:result.scored,uniqueTiles:result.uniqueTiles};
}
