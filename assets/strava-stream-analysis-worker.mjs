import {summarizeStravaStreams} from './strava-stream-analysis.mjs?v=2';
self.onmessage=({data})=>{
 const {requestId,row,response}=data??{};
 try{self.postMessage({requestId,result:summarizeStravaStreams(row,response)});}
 catch{self.postMessage({requestId,error:true});}
};
