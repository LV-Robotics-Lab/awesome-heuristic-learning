// A separate temporary Chromium profile, loopback only except the pinned T2 Python.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';

export async function open({w=1280,h=890,inputs=null}={}){
  const root=resolve(process.env.DOCS||fileURLToPath(new URL('../../docs/',import.meta.url)));
  const study=JSON.parse(await readFile(resolve(root,'lab/classic/gauges/release.json')));
  const allowed=new Set(Object.keys(study.source).flatMap(name=>[
    'https://raw.githubusercontent.com/baryon/heuristic-learning-lab/'+study.pin+'/experiments/feedback/'+name,
    'https://cdn.jsdelivr.net/gh/baryon/heuristic-learning-lab@'+study.pin+'/experiments/feedback/'+name]));
  const types={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
    '.css':'text/css','.html':'text/html','.txt':'text/plain','.svg':'image/svg+xml',
    '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
  const server=createServer(async(req,res)=>{
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/empty.html'){
        res.writeHead(200,{'content-type':'text/html'});
        res.end('<!doctype html><link rel="icon" href="data:,">');return;
      }
      if(inputs&&/^\/fixtures\/(?:A|[BC][123]_2)-\d+\.bin$/.test(path)){
        const bytes=await readFile(resolve(inputs,path.slice(10)));
        res.writeHead(200,{'content-type':'application/octet-stream'});res.end(bytes);return;
      }
      if(inputs&&['/test-worker.js','/check_episodes.py'].includes(path)){
        res.writeHead(200,{'content-type':types[extname(path)]||'text/plain'});
        res.end(await readFile(new URL('.'+path,import.meta.url)));return;
      }
      const file=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));
      assert(file.startsWith(root+sep));
      let data;
      try{data=await readFile(file)}catch(err){
        if(!process.env.REFERENCE_DOCS||err.code!=='ENOENT')throw err;
        data=await readFile(resolve(process.env.REFERENCE_DOCS,file.slice(root.length+1)));
      }
      res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});
      res.end(data);
    }catch{res.writeHead(404);res.end('not found')}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const site='http://127.0.0.1:'+server.address().port;
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright-core');
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']})
    .catch(e=>{server.close();throw e});
  const page=await browser.newPage({viewport:{width:w,height:h}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('response',r=>{if(r.status()>=400&&!allowed.has(r.url()))errors.push([r.status(),r.url()])});
  page.on('console',m=>{if(m.type()==='error'||process.env.VERBOSE)
    console.error(m.text().slice(0,280))});
  await page.route('**/*',r=>(new URL(r.request().url()).origin===site||allowed.has(r.request().url()))?r.continue():r.abort());
  return {page,site,version:browser.version(),errors,async close(){await browser.close();server.close()}};
}
