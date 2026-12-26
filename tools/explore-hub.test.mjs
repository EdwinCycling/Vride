import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountExploreHub} from '../assets/explore-hub.mjs';

class Element {
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes=new Map();this.hidden=false;this.textContent='';}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attributes.set(k,String(v));}
 getAttribute(k){return this.attributes.get(k)??null;}
 removeAttribute(k){this.attributes.delete(k);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 find(fn){if(fn(this))return this;for(const c of this.children){const f=c.find?.(fn);if(f)return f;}return null;}
}
function environment(){
 const listeners=new Map(),win={addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n)};
 const doc={defaultView:win,createElement:t=>new Element(t,doc),querySelector:()=>null};doc.head=doc.createElement('head');
 return {container:doc.createElement('dialog'),doc,listeners};
}
test('heatmap is the default and does not subscribe to the Strava route feed',()=>{
 const {doc,container,listeners}=environment(),original=globalThis.document;globalThis.document=doc;
 let owner='rider',subscriptions=0;
 const feed={subscribe(){subscriptions++;return ()=>{};},getRidesForOwner:()=>[]};
 try{
  const hub=mountExploreHub(container,{ownerId:'rider',getOwner:()=>owner,stravaMapFeed:feed});
  const page=key=>container.find(n=>n.dataset.page===key);
  assert.equal(page('map').getAttribute('aria-current'),'page');
  assert.ok(container.find(n=>n.textContent==='Mijn heatmap'));
  assert.equal(subscriptions,0);
  assert.equal(container.find(n=>n.type==='file'),null);
  page('plan').onclick();assert.equal(page('plan').getAttribute('aria-current'),'page');
  owner='other';page('map').onclick();assert.equal(page('plan').getAttribute('aria-current'),'page');
  owner='rider';page('map').onclick();assert.equal(page('map').getAttribute('aria-current'),'page');
  hub.destroy();assert.equal(listeners.size,0);
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});
test('anonymous exploration does not offer private GPS management',()=>{
 const {container}=environment();const hub=mountExploreHub(container,{ownerId:null,getOwner:()=>null,initialMode:'none'});
 assert.equal(container.find(n=>n.dataset.page==='archive'),null);hub.destroy();
});
