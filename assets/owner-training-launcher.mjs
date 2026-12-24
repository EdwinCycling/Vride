// Resolve the same owner-ready predicate for all private Training services and every callback.
export function resolveTrainingOwner({accountUid,user,cloudState,readyUid,privateQa=false,testTrainer=false,generationCurrent=true}={}){
 return generationCurrent&&!privateQa&&!testTrainer&&typeof accountUid==='string'&&accountUid.length>0&&user?.uid===accountUid&&user.isAnonymous===false&&cloudState==='ready'&&readyUid===accountUid?accountUid:null;
}
export function createTrainingLaunchScope({getContext,createOwnerTrainingDataLoader,listNativeRides}={}){
 if(typeof getContext!=='function'||typeof createOwnerTrainingDataLoader!=='function'||typeof listNativeRides!=='function')throw TypeError('Training launcher context required.');
 const current=()=>resolveTrainingOwner(getContext()),owner=current(),firebase=getContext().firebase;
 // Session planning remains usable offline, but no private service getter or IO occurs.
 if(!owner)return {owner:null,allowSessionFtp:()=>false};
 const check=()=>{if(current()!==owner)throw Error('Training account or cloud readiness changed.');};
 const guard=fn=>async(...args)=>{check();const result=await fn(...args);check();return result;};
 const ownerPlan=typeof firebase?.getOwnerTrainingPlan==='function'?firebase.getOwnerTrainingPlan(owner):null;
 const ftp=typeof firebase?.getOwnerFtpHistory==='function'?firebase.getOwnerFtpHistory(owner):null;
 const data=typeof firebase?.getOwnerNativeEvidence==='function'?createOwnerTrainingDataLoader({owner,getOwner:current,listNativeRides:guard(listNativeRides),getEvidenceStore:uid=>{check();return firebase.getOwnerNativeEvidence(uid);}}):null;
 return {owner,allowSessionFtp:()=>current()===owner,...(ownerPlan?{loadPlan:guard(ownerPlan.loadPlan),savePlan:guard(ownerPlan.savePlan)}:{}),...(ftp?{ftpStore:{loadTimeline:guard(ftp.loadTimeline),addEntry:guard(ftp.addEntry),deleteEntry:guard(ftp.deleteEntry)}}:{}),...(data?{loadTrainingData:guard(data)}:{})};
}
