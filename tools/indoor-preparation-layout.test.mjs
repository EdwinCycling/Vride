import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../ride.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../assets/indoor-preparation.css',import.meta.url),'utf8');
test('preparation keeps the start action in its own footer and options collapsed',()=>{
 const dialog=html.match(/<dialog id="indoorRideSetupDialog"[\s\S]*?<\/dialog>/)?.[0];
 assert.ok(dialog);
 const footer=dialog.match(/<footer class="indoor-setup-footer">([\s\S]*?)<\/footer>/)?.[1];
 assert.ok(footer?.includes('id="startRide"'));
 assert.ok(footer.includes('id="indoorBackToRoutes"'));
 assert.ok(footer.includes('id="indoorStartGuard"'));
 assert.match(html,/\$\('indoorQuickRideOptions'\)\.open=false/);
});
test('desktop preparation uses two columns with a narrow-screen fallback',()=>{
 assert.match(css,/#indoorRideSetupDialog\[open\]\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(css,/@media\(max-width:760px\)[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
});
