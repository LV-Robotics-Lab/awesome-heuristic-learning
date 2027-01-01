import {createServer} from 'node:http';
import {statSync,createReadStream} from 'node:fs';
import {resolve,extname} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {files} from '../../docs/lab/libero67/files.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const roots=[resolve(import.meta.dirname,'../../docs'),process.env.L67_HOOKS,process.env.L67_ASSETS].filter(Boolean);
const allowed=new Set(Object.values(files.remote).map(v=>v.upstream+'/'+v.path));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html;charset=utf-8',
  '.json':'application/json','.txt':'text/plain','.css':'text/css','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.py':'text/plain;charset=utf-8'};

export async function launch(policy,libero,work){
  const remote=!!process.env.L67_REMOTE;
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><title>LIBERO</title><main></main>');
      return;
    }
    if(url.pathname==='/tools67/worker.mjs'){
      res.setHeader('Content-Type','text/javascript');
      createReadStream(resolve(import.meta.dirname,'worker.mjs')).pipe(res);return;
    }
    const match=/^\/media\/sources\/libero67\/(policy|libero)\/(.+)$/.exec(url.pathname);
    const name=match?match[2]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(match&&(remote||!allowed.has(match[1]+'/'+name))){res.writeHead(404).end();return}
    if(match&&process.env.L67_BAD&&name.endsWith('perception.xz')){res.writeHead(200).end('Bad');return}
    if(!name.includes('..')&&!name.startsWith('/')){
      for(const base of match?[match[1]==='policy'?policy:libero]:roots){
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
        ...process.env.L67_CPU?['--disable-gpu','--enable-unsafe-swiftshader']:[]]});
    const page=await browser.newPage({viewport:{width:1420,height:1000},reducedMotion:'reduce',
      locale:'en-US',acceptDownloads:false,serviceWorkers:'block'});
    page.setDefaultTimeout(120000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('popup',p=>{errors.push('Popup');p.close()});
    page.on('download',()=>errors.push('Unexpected download'));
    if(process.env.L67_DEBUG)page.on('console',e=>console.error(e.type(),e.text().slice(0,480)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===origin||['blob:','data:'].includes(u.protocol)||remote&&
        ['raw.githubusercontent.com','cdn.jsdelivr.net'].includes(u.hostname))return route.continue();
      return route.abort();
    });
    await work(page,origin,browser.version());
    if(errors.length)throw Error(errors.join('\n'));
  }finally{await browser?.close();server.close()}
}

export async function init(page,origin,demo){
  await page.goto(origin+'/empty');
  return page.evaluate(async demo=>{
    const {receive}=await import('./lab/libero67/assets.js');
    const {init}=await import('./lab/libero67/engine.js');
    const signal=new AbortController().signal;
    const local=await receive(demo,signal);
    if(local.need().length)throw Error('Missing '+local.need().map(([k])=>k).join(', '));
    const driver=globalThis.driver=await init(signal,{demo,data:local.data});
    return driver.info;
  },demo);
}
