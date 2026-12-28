const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = __dirname, DATA = process.env.VRIDE_DATA_DIR || path.join(ROOT, '.vride-local');
fs.mkdirSync(DATA, { recursive: true });
const file = path.join(DATA, 'users.json');
const users = Object.assign(Object.create(null), fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
function password(value, salt = crypto.randomBytes(16).toString('hex')) { return { salt, hash: crypto.scryptSync(value, salt, 64).toString('hex') }; }
function save() { fs.writeFileSync(file, JSON.stringify(users, null, 2), { mode: 0o600 }); }
const sessions = new Map(), presence = new Map(), stravaRefreshes = new Map();
const kitIds = new Set(['visma-2026','uae-2026','lidl-trek-2026','soudal-2026','ef-2026','picnic-2026']);
const random = () => crypto.randomBytes(32).toString('hex');
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
const readBody = req => new Promise((resolve, reject) => { let data = ''; req.on('data', c => { data += c; if (data.length > 1000000) req.destroy(); }); req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(new Error('invalid JSON')); } }); req.on('error', reject); });
async function stravaToken(user) {
  if (!user.strava || !String(user.strava.scope || '').split(/[ ,]+/).includes('activity:write')) throw new Error('Connect Strava and allow activity uploads first.');
  if (user.strava.expires_at > Date.now() / 1000 + 60) return user.strava.access_token;
  if (!stravaRefreshes.has(user.id)) stravaRefreshes.set(user.id, (async () => {
    const response = await fetch('https://www.strava.com/oauth/token', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({client_id:process.env.STRAVA_CLIENT_ID, client_secret:process.env.STRAVA_CLIENT_SECRET, grant_type:'refresh_token', refresh_token:user.strava.refresh_token})});
    if (!response.ok) throw new Error('Could not refresh Strava access. Reconnect Strava.');
    const result = await response.json();
    Object.assign(user.strava, {access_token:result.access_token, refresh_token:result.refresh_token, expires_at:result.expires_at}); save();
    return result.access_token;
  })().finally(() => stravaRefreshes.delete(user.id)));
  return stravaRefreshes.get(user.id);
}
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webmanifest':'application/manifest+json' };
const server = http.createServer(async (req, res) => {
 try {
  const url = new URL(req.url, 'http://localhost');
  const token = (req.headers.cookie || '').split('; ').find(x => x.startsWith('vride_session='))?.slice(14);
  const session = sessions.get(token);
  if (session && session.expires < Date.now()) { sessions.delete(token); return json(res, 401, { error:'Session expired' }); }
  if (url.pathname.startsWith('/api/')) {
   if (req.method !== 'GET' && req.headers.origin !== `http://localhost:${server.address().port}` && req.headers.origin !== `http://127.0.0.1:${server.address().port}`) return json(res, 403, { error:'Invalid origin' });
   // The Firebase-backed Strava sync runs in Netlify Functions.
   if (['/api/strava/status','/api/strava/detail-consent'].includes(url.pathname) && req.method === 'GET') return json(res, 503, {
    code:'LOCAL_NETLIFY_REQUIRED', error:'Start deze app met Netlify Dev om de Strava-koppeling te controleren.' });
   if (url.pathname === '/api/login' && req.method === 'POST') {
    const { username, password: pass } = await readBody(req), user = users[username];
    const candidate = user && typeof pass === 'string' ? crypto.scryptSync(pass, user.salt, 64) : null;
    if (!candidate || !crypto.timingSafeEqual(candidate, Buffer.from(user.hash, 'hex'))) return json(res, 401, { error:'Incorrect username or password' });
    if (token) sessions.delete(token);
    const id = random(); sessions.set(id, { username, expires: Date.now() + 86400000 });
    res.setHeader('Set-Cookie', `vride_session=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
    return json(res, 200, { id:user.id, username });
   }
   if (url.pathname === '/api/register' && req.method === 'POST') {
    const {username, password: pass} = await readBody(req);
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_-]{3,30}$/.test(username) || typeof pass !== 'string' || pass.length < 8 || pass.length > 128 || Object.hasOwn(users, username)) return json(res, 400, {error:'Choose a unique username and a password of at least 8 characters'});
    users[username] = {id:crypto.randomUUID(), ...password(pass)}; save(); return json(res, 201, {});
   }
   if (!session) return json(res, 401, { error:'Sign in first' });
   const user = users[session.username];
   if (url.pathname === '/api/me' && req.method === 'GET') return json(res, 200, { id:user.id, username:session.username, kit:user.kit || null, strava:user.strava ? { athlete:user.strava.athlete, scope:user.strava.scope } : null, stravaConfigured:!!(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET) });
   if (url.pathname === '/api/profile/kit' && req.method === 'POST') { const b=await readBody(req); if (!kitIds.has(b.kit)) return json(res,400,{error:'Unknown clothing choice'}); user.kit=b.kit; save(); const rider=presence.get(user.id); if(rider) rider.kit=user.kit; return json(res,200,{kit:user.kit}); }
   if (url.pathname === '/api/logout' && req.method === 'POST') { sessions.delete(token); presence.delete(user.id); res.setHeader('Set-Cookie','vride_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return json(res, 200, {}); }
   if (url.pathname === '/api/presence' && req.method === 'POST') { const b = await readBody(req); if (b.active && typeof b.route === 'string' && b.route.length < 150 && Number.isFinite(b.position) && Number.isFinite(b.length) && b.length > 0 && b.length < 1000000) presence.set(user.id, { id:user.id, name:session.username, kit:user.kit || 'visma-2026', route:b.route, position:Math.max(0, Math.min(b.length, b.position)), length:b.length, loop:!!b.loop, ...(b.route === 'world' && typeof b.road === 'string' && b.road.length < 150 && ['x','y','z','heading'].every(k => Number.isFinite(b[k]) && Math.abs(b[k]) < 1000000) ? {road:b.road, x:b.x, y:b.y, z:b.z, heading:b.heading} : {}), time:Date.now() }); else presence.delete(user.id); return json(res, 200, {}); }
   if (url.pathname === '/api/riders' && req.method === 'GET') { const now=Date.now(); for (const [id, p] of presence) if (now-p.time>15000) presence.delete(id); return json(res, 200, [...presence.values()].filter(p=>p.id!==user.id)); }
   if (url.pathname === '/api/strava/start' && req.method === 'POST') { if (!process.env.STRAVA_CLIENT_ID || !process.env.STRAVA_CLIENT_SECRET) return json(res, 503, {error:'Strava is not configured'}); const body=await readBody(req); session.state=random(); session.stateTime=Date.now(); session.stravaReturn=body.returnTo==='settings' ? '/ride.html' : '/'; const callback=`http://localhost:${server.address().port}/api/strava/callback`; const params=new URLSearchParams({client_id:process.env.STRAVA_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'read,activity:write',state:session.state}); return json(res,200,{url:`https://www.strava.com/oauth/authorize?${params}`}); }
   if (url.pathname === '/api/strava/callback' && req.method === 'GET') { const state=session.state, returnPath=session.stravaReturn === '/ride.html' ? '/ride.html' : '/'; delete session.state; delete session.stravaReturn; const redirect=result=>{res.writeHead(302,{Location:`${returnPath}?strava=${result}`,'Cache-Control':'no-store'});res.end();}; if (!state || state!==url.searchParams.get('state') || Date.now()-session.stateTime>600000 || !url.searchParams.get('code')) return redirect('failed'); let response; try { response=await fetch('https://www.strava.com/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:process.env.STRAVA_CLIENT_ID,client_secret:process.env.STRAVA_CLIENT_SECRET,code:url.searchParams.get('code'),grant_type:'authorization_code'})}); } catch { return redirect('failed'); } if (!response.ok) return redirect('failed'); const result=await response.json(); user.strava={access_token:result.access_token,refresh_token:result.refresh_token,expires_at:result.expires_at,athlete:{id:result.athlete.id,firstname:result.athlete.firstname,lastname:result.athlete.lastname},scope:url.searchParams.get('scope')}; save(); return redirect('connected'); }
   if (url.pathname === '/api/strava/upload' && req.method === 'POST') {
    const b = await readBody(req);
    if (typeof b.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(b.id) || typeof b.tcx !== 'string' || b.tcx.length > 900000 || !b.tcx.startsWith('<?xml')) return json(res,400,{error:'Invalid ride file'});
    const {ordinaryTcxHasCoordinates}=await import('./assets/strava-sahara.js');
    if(b.virtualRoute!==undefined||ordinaryTcxHasCoordinates(b.tcx))return json(res,400,{error:'Virtual maps require owner-verified cloud export. Ordinary no-map TCX remains supported.'});
    let access; try { access = await stravaToken(user); } catch (e) { return json(res,400,{error:e.message}); }
    user.stravaUploads ||= Object.create(null);
    if (Object.hasOwn(user.stravaUploads,b.id)) return json(res,200,user.stravaUploads[b.id]);
    const entry = user.stravaUploads[b.id] = {status:'submitting', error:null}; save();
    const form = new FormData(); form.set('file',new Blob([b.tcx],{type:'application/vnd.garmin.tcx+xml'}),'ride.tcx'); form.set('data_type','tcx'); form.set('sport_type','VirtualRide'); form.set('trainer','1'); form.set('external_id',`vride-${user.id}-${b.id}`); form.set('name',String(b.name || 'VRide').slice(0,120));
    let response;
    try { response = await fetch('https://www.strava.com/api/v3/uploads',{method:'POST',headers:{Authorization:`Bearer ${access}`},body:form}); }
    catch { entry.status='unknown'; entry.error='Connection lost during upload. Check Strava before trying again.'; save(); return json(res,200,entry); }
    if (!response.ok) { delete user.stravaUploads[b.id]; save(); return json(res,502,{error:`Strava rejected the upload (HTTP ${response.status}).`}); }
    const result = await response.json(); entry.uploadId=String(result.id_str || result.id || ''); entry.status=result.status || 'Processing'; entry.error=result.error || null; entry.activityId=result.activity_id || null; save(); return json(res,200,entry);
   }
   if (url.pathname === '/api/strava/upload-status' && req.method === 'GET') {
    const id=url.searchParams.get('id'), entry=user.stravaUploads && Object.hasOwn(user.stravaUploads,id) ? user.stravaUploads[id] : null;
    if (!entry) return json(res,404,{error:'Upload not found'});
    if (!entry.uploadId || entry.activityId || entry.error) return json(res,200,entry);
    let access; try { access=await stravaToken(user); } catch(e) { return json(res,400,{error:e.message}); }
    const response=await fetch(`https://www.strava.com/api/v3/uploads/${encodeURIComponent(entry.uploadId)}`,{headers:{Authorization:`Bearer ${access}`}});
    if (!response.ok) return json(res,502,{error:`Could not check Strava upload (HTTP ${response.status}).`});
    const result=await response.json(); entry.status=result.status || 'Processing'; entry.error=result.error || null; entry.activityId=result.activity_id || null; save(); return json(res,200,entry);
   }
   if (url.pathname === '/api/strava/disconnect' && req.method === 'POST') { delete user.strava; save(); return json(res,200,{}); }
   return json(res,404,{error:'Not found'});
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res,405,{error:'Method not allowed'});
  const pathname=decodeURIComponent(url.pathname); if (pathname.split('/').some(x=>x.startsWith('.')) || pathname.startsWith('/server') || /^\/(?:output|tools|functions|netlify|node_modules|docs)(?:\/|$)/.test(pathname) || /\.(?:cjs|log)$/i.test(pathname)) return json(res,404,{error:'Not found'});
  const target=path.resolve(ROOT, '.'+(pathname==='/'?'/index.html':pathname)); if (!target.startsWith(ROOT+path.sep)) return json(res,404,{error:'Not found'});
  fs.readFile(target,(err,data)=>{ if(err) return json(res,404,{error:'Not found'}); res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}); res.end(data); });
 } catch { if (!res.headersSent) json(res,500,{error:'Server error'}); else res.end(); }
});
server.listen(Number(process.env.PORT)||8791, '127.0.0.1', ()=>console.log(`VRide local: http://localhost:${server.address().port}`));
