import {FRANCE_WEST_VILLAGE_SOURCE as source} from './simulated-france-west-village-source.mjs?v=1';
import {planGalibierVillages,mountGalibierVillages} from './simulated-galibier-villages.mjs?v=3';
export const planFranceWestVillages=options=>planGalibierVillages({...options,buildingSource:source});
export const mountFranceWestVillages=(THREE,scene,plan,options)=>mountGalibierVillages(THREE,scene,plan,{...options,groupName:'IGN representative France west village massing'});
