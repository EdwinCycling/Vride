// Single public release revision for the source-bound named Windy Bay turn.
import {WINDY_BAY_REVISION} from './windy-bay-authored-owner.mjs?v=1';
export const WINDY_BAY_PUBLIC_REVISION=WINDY_BAY_REVISION;
export const WINDY_BAY_SOURCE_GRAPH_REVISION='hill-gate-roundabout-r1';
export const WINDY_BAY_NAMED_ID='fjord-frost-windy';
export const WINDY_BAY_REVERSE_ID='fjord-frost-windy-reverse';
export const isWindyBayNamed=id=>id===WINDY_BAY_NAMED_ID||id===WINDY_BAY_REVERSE_ID;
export const windyBayEnabled=graph=>WINDY_BAY_PUBLIC_REVISION===WINDY_BAY_REVISION&&graph?.hillGateRoundabout?.revision===WINDY_BAY_SOURCE_GRAPH_REVISION;
export function windyBayWorldRevision(hillRevision){return hillRevision===WINDY_BAY_SOURCE_GRAPH_REVISION&&WINDY_BAY_PUBLIC_REVISION?`${hillRevision}+${WINDY_BAY_PUBLIC_REVISION}`:hillRevision;}
export function windyBayReverse(def){if(def?.id!==WINDY_BAY_NAMED_ID)return null;return {...def,id:WINDY_BAY_REVERSE_ID,name:`${def.name} omgekeerd`,edges:[...def.edges].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e)};}
export const WINDY_BAY_WITNESS=Object.freeze({path:'./windy-bay-owned/windy-bay-source-4cdc6e3efd96f99c37cf.json',sha256:'4cdc6e3efd96f99c37cffa17eb3796c82aee02039b0307ccf2af59c86380f59d',byteLength:3807560});
