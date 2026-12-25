// Loopback-only synthetic browser fixture. No account data or API calls.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),assets=path.join(root,'assets')+path.sep;
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.gz':'application/gzip'};
http.createServer((req,res)=>{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch{res.writeHead(400);res.end();return;}
 let file=null;
 if(pathname==='/analysis-records-browser.html')file=path.join(__dirname,'fixtures','analysis-records-browser.html');
 else if(pathname==='/analysis-studio-browser.html')file=path.join(__dirname,'fixtures','analysis-studio-browser.html');
 else if(pathname==='/analysis-parity-browser.html')file=path.join(__dirname,'fixtures','analysis-parity-browser.html');
 else if(pathname==='/analysis-parity-workspace-browser.html')file=path.join(__dirname,'fixtures','analysis-parity-workspace-browser.html');
 else if(pathname==='/training-studio-browser.html')file=path.join(__dirname,'fixtures','training-studio-browser.html');
 else if(pathname==='/training-insights-browser.html')file=path.join(__dirname,'fixtures','training-insights-browser.html');
 else if(pathname==='/landing-screens-browser.html')file=path.join(__dirname,'fixtures','landing-screens-browser.html');
 else if(pathname==='/locales.json')file=path.join(root,'locales.json');
 else if(pathname==='/strava-enrichment-browser.html')file=path.join(__dirname,'fixtures','strava-enrichment-browser.html');
 else if(pathname.startsWith('/assets/')&&!pathname.split('/').some(p=>p.startsWith('.'))){
  const candidate=path.resolve(root,'.'+pathname);
  if(candidate.startsWith(assets)&&mime[path.extname(candidate)])file=candidate;
 }
 if(!file){res.writeHead(404);res.end();return;}
 fs.readFile(file,(error,data)=>{if(error){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:data);});
}).listen(Number(process.env.PORT)||8793,'127.0.0.1',()=>console.log('Synthetic browser fixture ready.'));
