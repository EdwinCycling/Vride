import * as THREE from './vendor/three/0.160.0/build/three.module.js';
import {createNativeLoop,createRigidRegionFrame,splitNativeLoop} from './native-loop-region.mjs';
import {LECKHAMPTON_NATIVE_ROAD} from './leckhampton-native-road.mjs';
export const LECK_FRAME=createRigidRegionFrame({x:-11800,z:-8200,rotationRad:Math.PI/2});
export const LECK_NATIVE=createNativeLoop(THREE,LECKHAMPTON_NATIVE_ROAD,{id:'leckhampton',startStationM:850});
export const LECK_NATIVE_EDGES=splitNativeLoop(LECK_NATIVE,LECK_FRAME,{gatewayBStationM:LECK_NATIVE.lengthM*.75});
export const LECK_SIZE=6200;
