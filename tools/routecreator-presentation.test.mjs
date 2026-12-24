import test from 'node:test';
import assert from 'node:assert/strict';
import {routeCreatorPresentation} from '../assets/outdoor-route-creator-panel.mjs';
test('normal unavailable route planner cannot present inactive route construction or fictitious preview',()=>{assert.equal(routeCreatorPresentation({}),'unavailable');assert.equal(routeCreatorPresentation({providerAvailable:true}),'unavailable');assert.equal(routeCreatorPresentation({allowSyntheticPreview:'true'}),'unavailable');assert.equal(routeCreatorPresentation({allowSyntheticPreview:true}),'qa');assert.equal(routeCreatorPresentation({providerAvailable:true,onSubmit:()=>{}}),'provider');});
