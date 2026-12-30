'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const hostname = '127.0.0.1';
const port = Number(process.argv[2] || 5865);
const allowed = new Set(['index.html','style.css','decision.js','demo.js','report.js','fixtures.cjs',
  'export-before.cjs','export-after.cjs','export-retrieved.cjs','handoff.json',
  'ADR-001.md','CONTRACT.md','README.md','review.cjs','test.cjs']);
const types = {html:'text/html',css:'text/css',js:'text/javascript',pdf:'application/pdf',png:'image/png',json:'application/json'};
function publicFile(file) {
  if (allowed.has(file)) return true;
  try {
    const source = JSON.parse(fs.readFileSync(path.join(__dirname,'handoff.json'),'utf8')).source;
    return source === file && /^[A-Za-z0-9][A-Za-z0-9._-]*\.(md|json|txt|png|pdf)$/.test(file);
  } catch { return false; }
}
http.createServer((req,res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!['GET','HEAD'].includes(req.method) || req.headers.host !== hostname+':'+port || !publicFile(name)) {
    res.writeHead(404);
    return res.end();
  }
  fs.readFile(path.join(__dirname,name),(err,data)=>{
    if(err) {res.writeHead(404);return res.end();}
    const ext = path.extname(name).slice(1);
    res.writeHead(200,{
      'Content-Type':(types[ext]||'text/plain') + (['png','pdf'].includes(ext)?'':'; charset=utf-8'),
      'Content-Length':data.length, 'Cache-Control':'no-store',
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; connect-src 'none'; img-src data: 'self'; frame-ancestors 'none'; base-uri 'none'"
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(port,hostname,()=>console.log('http://'+hostname+':'+port+'/'));
