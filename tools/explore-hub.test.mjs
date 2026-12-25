import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountExploreHub} from '../assets/explore-hub.mjs';

// Minimal DOM for exercising navigation and ownership without reading GPS data.
class Element {
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes=new Map();this.hidden=false;this.textContent='';}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){for(const child of this.children)child.parent=null;this.children=[];this.append(...nodes);}
  addEventListener(name,fn){this.attributes.set("listener:"+name,fn);}
  setAttribute(key,value){this.attributes.set(key,String(value));}
  getAttribute(key){return this.attributes.get(key)??null;}
  removeAttribute(key){this.attributes.delete(key);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
  find(predicate){if(predicate(this))return this;for(const child of this.children){const found=child.find?.(predicate);if(found)return found;}return null;}
}
function environment(){
  const listeners=new Map(),win={addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name);}};
  const doc={defaultView:win,createElement:tag=>new Element(tag,doc),querySelector:()=>null};doc.head=doc.createElement('head');
  return {doc,win,listeners,container:doc.createElement('dialog')};
}

test('exploration opens the Strava map without file imports or GPS archive navigation',()=>{
  const {doc,container,listeners}=environment();const original=globalThis.document;globalThis.document=doc;
  let owner='rider',subscriptions=0,unsubscribed=0;
  const snapshot={phase:'consent',rides:[],revision:0,loaded:0,archiveCount:1};
  const feed={snapshot:()=>snapshot,subscribe(fn){subscriptions++;fn(snapshot);return ()=>unsubscribed++;}};
  try{
    const hub=mountExploreHub(container,{ownerId:'rider',getOwner:()=>owner,stravaMapFeed:feed,listActivities:async()=>[]});
    const page=key=>container.find(n=>n.dataset.page===key);
    assert.equal(page('map').getAttribute('aria-current'),'page');assert.equal(subscriptions,1);
    assert.equal(page('archive'),null);assert.equal(page('original'),null);
    assert.equal(container.find(n=>n.type==='file'),null);
    page('plan').onclick();assert.equal(page('plan').getAttribute('aria-current'),'page');assert.equal(subscriptions,2);
    assert.ok(container.find(n=>n.textContent.includes('Eerder gereden route bekijken')));
    snapshot.rides=[{id:'strava-export-1',name:'Ronde',startedAt:'2026-01-01'}];
    owner='other';page('map').onclick();assert.equal(page('plan').getAttribute('aria-current'),'page');
    owner='rider';page('map').onclick();assert.equal(page('map').getAttribute('aria-current'),'page');
    hub.destroy();assert.equal(unsubscribed,2);assert.equal(listeners.size,0);
  }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});

test('route preview choices come from the connected owner feed',()=>{
  const {doc,container}=environment();const original=globalThis.document;globalThis.document=doc;
  const snapshot={phase:'consent',rides:[],revision:0};
  let plannerListener;const feed={snapshot:()=>snapshot,subscribe(fn){fn(snapshot);plannerListener=fn;return ()=>{};}};
  try{
    const hub=mountExploreHub(container,{ownerId:'rider',getOwner:()=> 'rider',stravaMapFeed:feed});
    container.find(n=>n.dataset.page==='plan').onclick();
    snapshot.rides=[{id:'strava-export-1',name:'Ronde',startedAt:'2026-01-01'}];plannerListener(snapshot);
    const select=container.find(n=>n.tagName==='select'&&n.children.some(o=>o.value==='strava-export-1'));
    assert.ok(select);assert.equal(select.children[1].textContent,'2026-01-01 · Ronde');
    assert.equal(container.find(n=>n.type==='file'),null);hub.destroy();
  }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});

test('anonymous exploration does not offer private GPS management',()=>{
  const {container}=environment();const hub=mountExploreHub(container,{ownerId:null,getOwner:()=>null,initialMode:'none'});
  assert.equal(container.find(n=>n.dataset.page==='archive'),null);
  assert.equal(container.find(n=>n.dataset.page==='original'),null);hub.destroy();
});
