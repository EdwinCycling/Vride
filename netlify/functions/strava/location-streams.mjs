// Read location samples for one authenticated, selected activity only.
// The caller reduces the response to checkpoints before returning it.
export async function fetchStravaLocationStreams(token,id,fetchImpl=fetch){
 if(!/^[1-9]\d{0,29}$/.test(id))throw Error('Invalid activity ID');
 const url=new URL('https://www.strava.com/api/v3/activities/'+id+'/streams');
 url.search=new URLSearchParams({keys:'time,latlng',key_by_type:'true'}).toString();
 const response=await fetchImpl(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
 return response.ok?response.json():null;
}
