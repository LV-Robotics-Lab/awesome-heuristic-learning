// Single private Chrome context. Serve the chosen docs directory on loopback.
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';

export async function open(docs,w=820,h=480,reference=null){
  const root=resolve(docs);
  const types={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
    '.css':'text/css','.html':'text/html','.txt':'text/plain','.svg':'image/svg+xml',
    '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
  const server=createServer(async(req,res)=>{
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(path==='/camera-test.html'){
        res.writeHead(200,{'content-type':'text/html'});
        const base='/lab/copula/stack/r174/';
        const imports={three:base+'three.module.min.js'};
        for(const name of ['objects/MarchingCubes','geometries/RoundedBoxGeometry','environments/RoomEnvironment','controls/OrbitControls'])
          imports['three/addons/'+name+'.js']=base+name.split('/')[1]+'.js';
        res.end('<!doctype html><script type="importmap">'+JSON.stringify({imports})+'</script><link rel="icon" href="data:,"><body style="margin:0"><div><canvas width="820" height="480" style="width:820px;height:480px"></canvas><span class="stack-drop"></span></div></body>');
        return;
      }
      if(reference?.has(path)){
        const data=reference.get(path);
        res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'});
        res.end(data);return;
      }
      const file=resolve(root,'.'+(path.endsWith('/')?path+'index.html':path));
      assert(file.startsWith(root+sep));
      const data=await readFile(file);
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
  page.on('console',m=>{if(m.type()==='error'||process.env.VERBOSE&&m.type()==='warning')
    console.error(m.text().slice(0,280))});
  await page.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort());
  return {page,site,version:browser.version(),errors,async close(){await browser.close();server.close()}};
}
