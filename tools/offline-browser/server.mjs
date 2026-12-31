// Local test server. Only reviewed workbench inputs and public site files
// are served. The launched browser always has a new, temporary profile.
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {createReadStream,statSync} from 'node:fs';
import {commit,pins,repo,root} from '../../docs/lab/offline-browser/sources.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const dirs=[resolve(import.meta.dirname,'../../docs'),process.env.HCU_HOOKS,process.env.HCU_ASSETS].filter(Boolean);
const allowed=new Set(Object.keys(pins).flatMap(path=>[
  'https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+root+path,
  'https://cdn.jsdelivr.net/gh/'+repo+'@'+commit+'/'+root+path
]));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html;charset=utf-8',
  '.json':'application/json','.txt':'text/plain','.css':'text/css','.woff2':'font/woff2',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.py':'text/plain;charset=utf-8'};

export async function launch(work,run){
  const live=!!process.env.HCU_REMOTE;
  const requests=[];
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><title>HCU</title><main></main>');
      return;
    }
    const local=/^\/media\/sources\/offline-browser\/(.+)$/.exec(url.pathname);
    const name=local?local[1]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(local&&(live||!Object.hasOwn(pins,name))){res.writeHead(404).end();return}
    if(local&&process.env.HCU_BAD&&name==='cases.py'){
      res.writeHead(200).end('Wrong bytes');return;
    }
    if(!name.includes('..')&&!name.startsWith('/')){
      for(const base of local?[work]:dirs){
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
        '--renderer-process-limit=1','--num-raster-threads=1']});
    const page=await browser.newPage({viewport:{width:1420,height:1000},reducedMotion:'reduce',
      locale:'en-US',acceptDownloads:false});
    page.setDefaultTimeout(75000);
    const violations=[];
    page.on('pageerror',e=>violations.push(e.message));
    page.on('popup',p=>{violations.push('Popup');p.close()});
    page.on('download',()=>violations.push('System download'));
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      let child=false;
      try{child=!!req.frame().parentFrame()}catch{}
      if(child&&['https:','http:'].includes(url.protocol)){
        violations.push('Network request from sandbox '+url.host);
        return route.abort();
      }
      if(url.origin===origin||url.protocol==='data:'||url.protocol==='blob:')return route.continue();
      if(live&&allowed.has(url.href)){
        requests.push(url.href);
        return route.continue();
      }
      return route.abort();
    });
    if(process.env.HCU_LOG)page.on('console',msg=>{
      if(['warning','error','info'].includes(msg.type()))console.error(msg.type(),msg.text().slice(0,300));
    });
    await run(page,origin,browser.version(),requests);
    if(violations.length)throw Error(violations.join('\n'));
  }finally{
    await browser?.close();server.closeAllConnections();server.close();
  }
}
