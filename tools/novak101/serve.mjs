import {createServer} from 'node:http';
import {readFileSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname} from 'node:path';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {repo,selection} from '../../docs/lab/novak101/sources.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const roots=[resolve(import.meta.dirname,'../../docs'),process.env.NV_HOOKS,process.env.NV_ASSETS].filter(Boolean);
const pins=JSON.parse(readFileSync(roots[0]+'/lab/novak101/pins.json','utf8'));
const files=selection(pins);
const allowed=new Set(files.flatMap(x=>[
  'https://raw.githubusercontent.com/'+repo+'/'+x.sha+'/'+x.path,
  'https://cdn.jsdelivr.net/gh/'+repo+'@'+x.sha+'/'+x.path
]));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html;charset=utf-8',
  '.json':'application/json','.txt':'text/plain','.css':'text/css','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.py':'text/plain;charset=utf-8'};

export async function launch(v1,v2,work){
  const remote=!!process.env.NV_REMOTE;
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><title>SO-101</title><main></main>');
      return;
    }
    const local=/^\/media\/sources\/novak101\/(v[12])\/(.+)$/.exec(url.pathname);
    const name=local?local[2]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(local&&(remote||!files.some(x=>x.name===local[1]+'/'+name))){res.writeHead(404).end();return}
    if(local&&process.env.NV_BAD&&name==='policy.py'){res.writeHead(200).end('Incorrect asset');return}
    if(!name.includes('..')&&!name.startsWith('/')){
      for(const base of local?[local[1]==='v1'?v1:v2]:roots){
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
      if(u.origin===origin||['blob:','data:'].includes(u.protocol)||remote&&allowed.has(u.href))return route.continue();
      return route.abort();
    });
    await work(page,origin,browser.version());
    if(errors.length)throw Error(errors.join('\n'));
  }finally{await browser?.close();server.close()}
}
