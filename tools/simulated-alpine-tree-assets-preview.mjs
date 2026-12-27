import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {writeFile} from 'node:fs/promises';
import {makeSimulatedSellaPine} from '../assets/simulated-sella-conifer.mjs';
import {makeFranceForestPineProxy,makeFranceForestBroadleaf} from '../assets/simulated-france-forest.mjs';
import {makeAlpineTreeAsset} from '../assets/simulated-alpine-tree-assets.mjs';
const out={};for(const kind of ['pine','broad'])for(const high of [false,true])for(const v of [0,1])for(const mode of ['old','new']){const g=mode==='new'?makeAlpineTreeAsset(T,{kind,high,variant:v}):kind==='pine'?high?makeSimulatedSellaPine(T,75,{variant:v}):makeFranceForestPineProxy(T,v):makeFranceForestBroadleaf(T,high,v);out[[kind,high?'near':'proxy',v,mode].join('-')]={position:[...g.attributes.position.array],normal:[...g.attributes.normal.array],color:[...g.attributes.color.array],index:g.index?[...g.index.array]:Array.from({length:g.attributes.position.count},(_,i)=>i)};g.dispose();}
await writeFile(process.argv[2],JSON.stringify(out));
