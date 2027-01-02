// A fixed Snowridge ride may use the authored virtual landscape rather than
// overlaying the unrelated measured Cotswold region. Never change the graph,
// source terrain data or route elevation. Unknown contexts keep existing owners.
import {snowridgeFanAreaForCircuit} from './swift-fan-backing.mjs?v=8';
export const SNOWRIDGE_SYNTHETIC_TERRAIN='synthetic-snowridge';
export const EXISTING_WORLD_TERRAIN='existing-world';
export function snowridgeSceneTerrainOwner({world,winter,fjord,circuit,graph,race,trial}={}){
 if(world!==true||winter!==false||fjord!==false||race!==false||trial!==false)return EXISTING_WORLD_TERRAIN;
 try{return snowridgeFanAreaForCircuit(circuit,graph)==='snowridge-n3'?SNOWRIDGE_SYNTHETIC_TERRAIN:EXISTING_WORLD_TERRAIN;}
 catch{return EXISTING_WORLD_TERRAIN;}
}
export function snowridgeSceneCredit(language){return language==='nl'?'Snowridge: virtueel landschap; gemeten Leckhampton-terrein en OSM-objecten worden in deze rit niet weergegeven.':language==='de'?'Snowridge: virtuelle Landschaft; gemessenes Leckhampton-Gelände und OSM-Objekte werden auf dieser Fahrt nicht angezeigt.':'Snowridge: synthetic landscape; measured Leckhampton terrain and OSM objects are not displayed on this ride.';}
