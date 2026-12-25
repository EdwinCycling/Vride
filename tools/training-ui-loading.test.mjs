import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingPanel} from '../assets/training-ui.mjs';

function deferred(){
 let resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(options){
 const listeners=new Map(),content={scrollTop:0};
 const root={
  innerHTML:'',setAttribute(){},addEventListener(type,fn){listeners.set(type,fn);},
  showModal(){this.open=true;},close(){this.open=false;},
  querySelector(selector){return selector==='.vt-content'?content:{focus(){},scrollIntoView(){}};}
 };
 const doc={activeElement:{focus(){}},createElement(){return root;}};
 const panel=createTrainingPanel({host:{ownerDocument:doc,append(){}},...options});
 const tab=id=>listeners.get('click')({target:{closest:()=>({dataset:{act:'tab',id},disabled:false})}});
 return {panel,root,tab};
}

test('planning is usable while measured data loads and FTP waits for its sources',async()=>{
 const measurements=deferred(),ftp=deferred();
 const {panel,root,tab}=fixture({
  loadPlan:async()=>[],savePlan:async()=>{},loadTrainingData:()=>measurements.promise,
  ftpStore:{loadTimeline:()=>ftp.promise},allowSessionFtp:()=>true
 });
 const opening=panel.open();
 await turn();
 assert.match(root.innerHTML,/Gemeten ritten worden geladen/);
 tab('planning');
 assert.match(root.innerHTML,/Weekagenda/);
 assert.doesNotMatch(root.innerHTML,/data-act="new"[^>]*disabled/);
 tab('data');
 assert.match(root.innerHTML,/FTP-gegevens worden geladen/);
 assert.doesNotMatch(root.innerHTML,/data-role="ftp-entry"/);
 ftp.resolve([]);measurements.resolve({measuredActivities:[]});
 await opening;
 assert.match(root.innerHTML,/data-role="ftp-entry"/);
 panel.close();
 assert.equal(root.innerHTML,'');
});

test('a late response cannot reopen or repopulate a closed training panel',async()=>{
 const measurements=deferred();
 const {panel,root}=fixture({loadTrainingData:()=>measurements.promise});
 const opening=panel.open();
 await turn();panel.close();
 measurements.resolve({measuredActivities:[]});
 await opening;
 assert.equal(panel.isOpen(),false);
 assert.equal(root.innerHTML,'');
});

test('a failed plan stays blocked while a separate measurement failure is reported',async()=>{
 const {panel,root,tab}=fixture({
  loadPlan:async()=>{throw Error('plan');},savePlan:async()=>{},
  loadTrainingData:async()=>{throw Error('measurements');}
 });
 await panel.open();tab('planning');
 assert.match(root.innerHTML,/Planning kon niet worden geladen/);
 assert.match(root.innerHTML,/Gemeten gegevens konden niet worden geladen/);
 assert.match(root.innerHTML,/data-act="new"[^>]*disabled/);
 panel.close();
});
