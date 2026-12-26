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

test('exploration opens the owner map and gates navigation on the active account',()=>{
  const {container,listeners}=environment();let owner='rider',maps=0,plans=0,mapClosed=0,planClosed=0,planOptions;
  const feed={getRidesForOwner:id=>id==='rider'?[{id:'ride-1'}]:[]};
  const hub=mountExploreHub(container,{ownerId:'rider',getOwner:()=>owner,stravaMapFeed:feed,
    mapFactory:(host,opts)=>{maps++;assert.equal(opts.feed,feed);assert.equal(opts.ownerId,'rider');return {destroy(){mapClosed++;}};},
    plannerFactory:(host,opts)=>{plans++;planOptions=opts;return {destroy(){planClosed++;}};}});
  const page=key=>container.find(n=>n.dataset.page===key);
  assert.equal(page('map').getAttribute('aria-current'),'page');assert.equal(maps,1);
  assert.equal(page('archive'),null);assert.equal(container.find(n=>n.type==='file'),null);
  page('plan').onclick();assert.equal(plans,1);assert.equal(page('plan').getAttribute('aria-current'),'page');
  assert.equal(planOptions.ownerId,'rider');assert.deepEqual(planOptions.getKnownRides(),[{id:'ride-1'}]);
  owner='other';page('map').onclick();assert.equal(page('plan').getAttribute('aria-current'),'page');
  owner='rider';page('map').onclick();assert.equal(page('map').getAttribute('aria-current'),'page');assert.equal(planClosed,1);
  hub.destroy();assert.equal(mapClosed,1);assert.equal(listeners.size,0);
});
test('anonymous exploration does not offer private GPS management',()=>{
  const {container}=environment();const hub=mountExploreHub(container,{ownerId:null,getOwner:()=>null,initialMode:'none'});
  assert.equal(container.find(n=>n.dataset.page==='archive'),null);
  assert.equal(container.find(n=>n.dataset.page==='original'),null);hub.destroy();
});
