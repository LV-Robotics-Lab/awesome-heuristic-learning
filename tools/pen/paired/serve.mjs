// Serve two checked input files on loopback. Block other network requests.
import {createServer} from 'node:http';
import {statSync,createReadStream,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,extname} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const pins=JSON.parse(readFileSync(new URL('./pins.json',import.meta.url),'utf-8'));
const roots=[resolve(import.meta.dirname,'../../../docs'),process.env.PW_HOOKS,process.env.PW_ASSETS].filter(Boolean);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html;charset=utf-8',
  '.json':'application/json','.txt':'text/plain','.css':'text/css','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.py':'text/plain;charset=utf-8'};

export async function launch(file,work){
  const sources=new Map();
  for(const f of ['365b.py','365b-thick.py']){
    const bytes=readFileSync(resolve(file,f));
    if(bytes.length!==365||createHash('sha256').update(bytes).digest('hex')!==pins.unitree[f])throw Error(f);
    sources.set('/media/sources/'+f+'.txt',bytes);
  }
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end('<!doctype html><title>Pen check</title>');
      return;
    }
    if(sources.has(url.pathname)){
      res.writeHead(200,{'Content-Type':'text/plain'}).end(sources.get(url.pathname));return;
    }
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!name.includes('..')&&!name.startsWith('/')){
      for(const base of roots){
        const path=resolve(base,name),s=statSync(path,{throwIfNoEntry:false});
        if(!s?.isFile())continue;
        res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream',
          'Content-Length':s.size,'Cache-Control':'no-cache'});
        createReadStream(path).pipe(res);return;
      }
    }
    res.writeHead(404).end();
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  let browser;
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true,
      args:['--disable-background-networking','--disable-extensions','--renderer-process-limit=1','--num-raster-threads=1',
        '--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',
      locale:'en-US',acceptDownloads:false,serviceWorkers:'block'});
    page.setDefaultTimeout(120000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);if(process.env.PW_DEBUG)console.error(e.stack??e.message)});
    page.on('popup',p=>{errors.push('Popup');p.close()});
    page.on('download',()=>errors.push('Unexpected download'));
    if(process.env.PW_DEBUG)page.on('console',e=>console.error(e.type(),e.text().slice(0,480)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      return u.origin===origin||['blob:','data:'].includes(u.protocol)?route.continue():route.abort();
    });
    await work(page,origin,browser.version());
    if(errors.length)throw Error(errors.join('\n'));
  }finally{await browser?.close();server.close()}
}
