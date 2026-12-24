import test from 'node:test';
import assert from 'node:assert/strict';
import {explorerToolbarActions} from '../assets/explore-private-map.mjs';
test('owner Explorer exposes real actions only; fictional example requires explicit QA boolean',()=>{const actions=value=>explorerToolbarActions(value).map(x=>x['data-action']);for(const value of [undefined,false,null,0,'true',1])assert.deepEqual(actions(value),['refresh','clear-all']);assert.deepEqual(actions(true),['refresh','clear-all','example']);});
