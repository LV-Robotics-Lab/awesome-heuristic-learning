// Single private Chrome context. Serve the chosen docs directory on loopback.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';

export async function open(docs,w=1280,h=890,inputs=null){
  const root=resolve(docs);
  const types={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
    '.css':'text/css','.html':'text/html','.txt':'text/plain','.svg':'image/svg+xml',
    '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
  const server=createServer(async(req,res)=>{
    try{
      if(process.env.VERBOSE)console.log('request',req.url);
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/empty.html'){
        res.writeHead(200,{'content-type':'text/html'});
        res.end('<!doctype html><link rel="icon" href="data:,">');return;
      }
      if(inputs&&/^\/inputs\/(fixed|random)-(open|feedback)-[0-9]+\.bin$/.test(path)){
        const bytes=await readFile(resolve(inputs,path.slice(8)));
        res.writeHead(200,{'content-type':'application/octet-stream'});res.end(bytes);return;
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
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1',
      '--renderer-process-limit=1','--disable-background-networking']}).catch(e=>{server.close();throw e});
  const page=await browser.newPage({viewport:{width:w,height:h}});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
  page.on('console',m=>{if(m.type()==='error'||process.env.VERBOSE)
    console.error(m.text().slice(0,280))});
  const orig=JSON.parse(await readFile(new URL('./source.json',import.meta.url))).model.url;
  await page.route('**/*',r=>(new URL(r.request().url()).origin===site||r.request().url()===orig)?r.continue():r.abort());
  return {page,site,version:browser.version(),errors,async close(){await browser.close();server.close()}};
}
