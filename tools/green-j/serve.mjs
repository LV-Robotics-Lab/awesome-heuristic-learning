import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)('playwright');
const assets=[resolve(import.meta.dirname,'../../docs'),process.env.GJ_HOOKS,process.env.GJ_ASSETS].filter(Boolean);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html;charset=utf-8',
  '.json':'application/json','.txt':'text/plain','.css':'text/css','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.py':'text/plain;charset=utf-8'};

// An untracked, SHA-checked local input replaces remote source downloads in
// automated tests. Except for this explicit mapping only docs/ is served.
export async function launch(work){
  const source=process.env.GJ_ORIG;
  if(!source)throw Error('Set GJ_ORIG to the pinned, external green-j folder');
  let fallback=false;
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><title>Green J</title>');
      return;
    }
    // Only sensor inputs are served for the optional fixed-input diagnostic.
    const pair=/^\/pair\/((?:6|84)-(?:yq|30[1-8])\.rgb)$/.exec(url.pathname);
    if(pair&&process.env.GJ_PAIR){
      const path=resolve(process.env.GJ_PAIR,pair[1]);
      if(!statSync(path,{throwIfNoEntry:false})?.isFile()){res.writeHead(404).end();return}
      res.writeHead(200,{'Content-Type':'application/octet-stream'});
      createReadStream(path).pipe(res);return;
    }
    const local=/^\/media\/sources\/green-j\/(30[1-8]\.py)$/.exec(url.pathname);
    const name=local?local[1]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(local&&fallback){res.writeHead(200).end('incorrect');return}
    if(!name.includes('..')&&!name.startsWith('/')){
      for(const base of local?[resolve(source,'edits')]:assets){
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
      args:['--disable-background-networking','--disable-extensions','--disable-gpu',
        '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
    const page=await browser.newPage({viewport:{width:1420,height:1000},reducedMotion:'reduce',
      locale:'en-US',acceptDownloads:false,serviceWorkers:'block'});
    page.setDefaultTimeout(75000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('popup',p=>{errors.push('Popup');p.close()});
    page.on('download',()=>errors.push('Unexpected download'));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===origin||['blob:','data:'].includes(u.protocol))return route.continue();
      return route.abort();
    });
    await work(page,origin,browser.version(),()=>{fallback=true});
    if(errors.length)throw Error(errors.join('\n'));
  }finally{await browser?.close();server.close()}
}
