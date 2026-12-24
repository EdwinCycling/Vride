// Synthetic SKC browser fixture. Run with: node tools/serve-skc-fixture.cjs
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'assets') + path.sep;
const mime = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json' };
http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { res.writeHead(400); res.end(); return; }
  let file;
  if (pathname === '/skc-browser.html') file = path.join(root, 'tools', 'fixtures', 'skc-browser.html');
  else if (pathname.startsWith('/assets/') && !pathname.split('/').some(part => part.startsWith('.'))) {
    file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(assets) || !mime[path.extname(file)]) file = null;
  }
  if (!file) { res.writeHead(404); res.end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type':mime[path.extname(file)], 'Cache-Control':'no-store' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(8792, '127.0.0.1', () => console.log('SKC test: http://127.0.0.1:8792/skc-browser.html'));
