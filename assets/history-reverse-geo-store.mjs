// Derived place labels stay on this device. The owner is part of every key.
// Neither GPS points nor route names are stored here.
const DATABASE='vride-reverse-geo',STORE='labels';
export function createReverseGeoStore({indexedDB=globalThis.indexedDB}={}){
 let connection=null;
 function open(){
  if(!indexedDB)return Promise.reject(Error('Local database unavailable'));
  if(!connection)connection=new Promise((resolve,reject)=>{
   const request=indexedDB.open(DATABASE,1);
   request.onupgradeneeded=()=>{const store=request.result.createObjectStore(STORE,{keyPath:['owner','id']});store.createIndex('owner','owner');};
   request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();connection=null;};resolve(request.result);};
   request.onerror=()=>{connection=null;reject(Error('Local database unavailable'));};
   request.onblocked=()=>{connection=null;reject(Error('Local database blocked'));};
  });
  return connection;
 }
 async function transaction(mode,operation){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode);let value;
   try{const req=operation(tx.objectStore(STORE));if(req)req.onsuccess=()=>{value=req.result;};}
   catch(error){tx.abort();reject(error);return;}
   tx.oncomplete=()=>resolve(value);
   tx.onabort=tx.onerror=()=>reject(Error('Local database operation failed'));
  });
 }
 function ownerKey(owner){if(typeof owner!=='string'||!owner)throw Error('Owner required');return owner;}
 return {
  list:owner=>transaction('readonly',s=>s.index('owner').getAll(ownerKey(owner))),
  get:(owner,id)=>transaction('readonly',s=>s.get([ownerKey(owner),id])),
  put:record=>transaction('readwrite',s=>{ownerKey(record.owner);return s.put(record);}),
  clear:owner=>transaction('readwrite',s=>{
   const req=s.index('owner').openKeyCursor(IDBKeyRange.only(ownerKey(owner)));
   req.onsuccess=()=>{const cursor=req.result;if(cursor){s.delete(cursor.primaryKey);cursor.continue();}};
   return null;
  })
 };
}
