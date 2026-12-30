import {readFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {WINDY_BAY_WITNESS,WINDY_BAY_SOURCE_GRAPH_REVISION,WINDY_BAY_PUBLIC_REVISION} from '../assets/windy-bay-mode.mjs';
assert(/^\.\/windy-bay-owned\/windy-bay-source-[0-9a-f]{20}\.json$/.test(WINDY_BAY_WITNESS.path));
const file=new URL(WINDY_BAY_WITNESS.path,new URL('../assets/',import.meta.url)),bytes=await readFile(file),name=file.pathname.split('/').at(-1);
assert.equal(bytes.byteLength,WINDY_BAY_WITNESS.byteLength);assert.equal(createHash('sha256').update(bytes).digest('hex'),WINDY_BAY_WITNESS.sha256);assert(name.includes(WINDY_BAY_WITNESS.sha256.slice(0,20)));
const m=JSON.parse(bytes);assert.equal(m.schema,'windy-bay-source-transaction-v1');assert.equal(m.revision,WINDY_BAY_PUBLIC_REVISION);assert.equal(m.graphRevision,WINDY_BAY_SOURCE_GRAPH_REVISION);assert.deepEqual((await readdir(new URL('.',file))).sort(),[name]);
assert.equal(m.roadRemoved.length,178);assert.equal(m.supportRemoved.length,270);assert.equal(m.roadContext.length,169);assert.equal(m.metrics.newOverlapArea,0);assert.equal(m.metrics.outerOverlapArea,0);assert.equal(m.metrics.supportOutsidePavedUncovered,0);
console.log('Windy Bay public source verified:',name,bytes.byteLength,'bytes');
