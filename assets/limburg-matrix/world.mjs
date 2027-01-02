import {createLimburgWorld} from '../limburg-ride/landscape-world.mjs';
import {limburgParts} from './catalogue.mjs';
import {adaptDesignedMatrix} from './model-adapter.mjs';

export async function createMatrixWorld(id){
  const world=await createLimburgWorld({matrixBase:new URL('./',import.meta.url),adaptMatrix:adaptDesignedMatrix});
  const reverse=id.endsWith('-reverse'),partId=reverse?id.slice(0,-8):id;
  const part=limburgParts(world.data,world.descents,world.manifest.streets).find(p=>p.id===partId);
  if(!part)throw Error('Onbekende Limburgse deelrit');
  const length=part.end-part.start;
  const station=s=>reverse?part.end-Math.max(0,Math.min(length,s)):part.start+Math.max(0,Math.min(length,s));
  const model={...world.model,position(s){
    const p=world.model.position(station(s));
    return reverse?{...p,tx:-p.tx,tz:-p.tz}:p;
  },length};
  return {...world,model,
    update:(s,d,t,c)=>world.update(station(s),reverse?-d:d,t,c),
    sampleContact:(s,lane,_reverse,out)=>world.sampleContact(station(s),lane,reverse,out),
    roadHeightAt:(s,x,z)=>world.roadHeightAt(station(s),x,z)};
}
