// Local previews are bound to the loopback address. Support seeking in large MP4s.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { basename, extname, sep, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('../docs/', import.meta.url)));
const port = Number(process.argv[2] || 4176);
const types = {'.obj':'model/obj','.xml':'application/xml','.gz':'application/gzip','.bin':'application/octet-stream','.wasm':'application/wasm','.json':'application/json','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.dy':'text/plain; charset=utf-8',
  '.md':'text/markdown; charset=utf-8','.ts':'text/plain; charset=utf-8',
  '.i4':'application/octet-stream','.f32':'application/octet-stream',
  '.in':'text/plain; charset=utf-8','.h':'text/plain; charset=utf-8','.c':'text/plain; charset=utf-8',
  '.mjs':'text/javascript','.npz':'application/octet-stream','.whl':'application/octet-stream','.py':'text/plain; charset=utf-8','.zip':'application/zip',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.wav':'audio/wav','.mp4':'video/mp4','.jpg':'image/jpeg',
  '.webp':'image/webp','.ply':'application/octet-stream','.png':'image/png','.gif':'image/gif','.bib':'text/plain; charset=utf-8','.csv':'text/csv; charset=utf-8','.txt':'text/plain; charset=utf-8'};
createServer(async (req,res) => {
  const end = n => {res.writeHead(n); res.end()};
  if (!['GET','HEAD'].includes(req.method)) return end(405);
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file = await realpath(resolve(root, '.' + (pathname.endsWith('/') ? pathname+'index.html' : pathname)));
    const mime=basename(file)==='LICENSE'?types['.txt']:types[extname(file)];
    if (!file.startsWith(root+sep)||!mime) return end(404);
    const {size}=await stat(file);
    if(!size&&req.headers.range){res.setHeader('Content-Range','bytes */0');return end(416)}
    let start=0, stop=size-1;
    const range=req.headers.range;
    if (range) {
      const pair=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(!pair||(!pair[1]&&!pair[2]))return end(416);
      if(!pair[1])start=Math.max(0,size-Number(pair[2]));
      else {start=Number(pair[1]);if(pair[2])stop=Math.min(stop,Number(pair[2]))}
      if (start>stop) {res.setHeader('Content-Range','bytes */'+size);return end(416)}
      res.setHeader('Content-Range','bytes '+start+'-'+stop+'/'+size);
    }
    res.writeHead(range?206:200,{'Content-Type':mime,'Content-Length':stop-start+1,
      'Accept-Ranges':'bytes','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD'||!size)return res.end();
    createReadStream(file,{start,end:stop}).on('error',()=>res.destroy()).pipe(res);
  } catch {if(res.headersSent)res.destroy();else end(404)}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
