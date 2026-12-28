import {VENTOUX_NETWORK} from './network.mjs';
import {addVentouxWorldCandidate} from './world-adapter.mjs';
import {ventouxCatalogue} from './world-catalogue.mjs';

export function installVentouxWorld(world){
  if(!VENTOUX_NETWORK)return {circuits:[],trials:[],starts:[],offset:null};
  const candidate=addVentouxWorldCandidate(world,VENTOUX_NETWORK);
  Object.assign(world,candidate.graph);
  return {...ventouxCatalogue(candidate.routes,world),starts:candidate.starts,offset:candidate.worldOffset};
}
