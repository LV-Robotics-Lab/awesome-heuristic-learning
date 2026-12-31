// Bind only to loopback. Only trace references and public site files are served.
// No external media, analytics or signed-in browser are required.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {extname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm',
  '.html':'text/html;charset=utf-8','.css':'text/css','.json':'application/json','.wav':'audio/wav',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.txt':'text/plain'};
const doc=resolve(import.meta.dirname,'../../docs');
import {revision,locked} from '../../docs/lab/promptpo/hashes.js';
const publicDirs=[doc,process.env.PP_HOOKS,process.env.PP_ASSETS].filter(Boolean);
export async function launch(work,run){
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="UTF-8"><title>PromptPO</title>');return;
    }
    const fixture=/^\/test\/(audit\.py|[a-z]+\.json|[a-z]+-\d+-[15]\.bin)$/.exec(url.pathname);
    const name=fixture?fixture[1]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!name.startsWith('/')&&!name.includes('..')){
      for(const dir of fixture?[name==='audit.py'?import.meta.dirname:resolve(work)]:publicDirs){
        const file=resolve(dir,name),stat=statSync(file,{throwIfNoEntry:false});
        if(stat?.isFile()){
          res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
            'Content-Length':stat.size,'Cache-Control':'no-cache'});
          createReadStream(file).pipe(res);return;
        }
      }
    }
    res.writeHead(404).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try{
    const url='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,
      args:['--disable-background-networking','--disable-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1','--disable-extensions']});
    const page=await browser.newPage({viewport:{width:1440,height:960},locale:'en-US',reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      for(const prefix of [
        'https://raw.githubusercontent.com/Stephanehk/PromptPO/'+revision+'/',
        'https://cdn.jsdelivr.net/gh/Stephanehk/PromptPO@'+revision+'/'
      ]){
        if(!u.href.startsWith(prefix))continue;
        const name=u.href.slice(prefix.length);
        if(!Object.hasOwn(locked,name))return route.abort();
        if(!process.env.PP_SRC||process.env.PP_LIVE)return route.continue();
        return route.fulfill({path:resolve(process.env.PP_SRC,name),headers:{'Access-Control-Allow-Origin':'*'}});
      }
      return u.origin===url||['blob:','data:'].includes(u.protocol)?route.continue():route.abort();
    });
    page.on('pageerror',error=>console.error(error));
    await run(page,url,browser.version());
  }finally{
    await browser?.close();
    server.closeAllConnections();server.close();
  }
}

// One ephemeral worker at a time. No loaded program or Python state is shared.
export async function worker(page,base,test,...args){
  return page.evaluate(({text,args})=>new Promise((resolve,reject)=>{
    const src='('+text+')(...'+JSON.stringify(args)+').then(value=>postMessage({value}),'+
      'e=>postMessage({error:String(e.stack||e)}))';
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const w=new Worker(url,{type:'module'});
    const close=()=>{w.terminate();URL.revokeObjectURL(url)};
    w.onerror=e=>{close();reject(Error(e.message))};
    w.onmessage=({data})=>{
      if(data.progress){console.log(data.progress);return}
      close();
      data.error?reject(Error(data.error)):resolve(data.value);
    };
  }),{text:test.toString(),args:[base,...args]});
}
