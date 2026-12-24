import {loadFixedReverseGeo} from './history-reverse-geo.mjs';
import {planWeatherRequest,fetchWeatherPlan,buildEnvironmentColumns} from './ride-environment-weather.mjs';

let geo;
self.onmessage=async({data})=>{
 try{
  const {points}=data;
  geo??=loadFixedReverseGeo().catch(error=>{geo=null;throw error;});
  const index=await geo,places=points.map(p=>index.lookup({...p,sourceKind:'user-original-file'},{localLocationUse:true}));
  const plan=planWeatherRequest(points);let weather=null;
  if(plan.status==='planned')weather=await fetchWeatherPlan(plan);
  self.postMessage({id:data.id,value:buildEnvironmentColumns(points,places,plan,weather)});
 }catch{self.postMessage({id:data.id,error:true});}
};
