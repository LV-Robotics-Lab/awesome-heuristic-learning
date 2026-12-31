// Bind only to loopback. Only WAV fixtures and public site files are served.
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
const publicDirs=[doc,process.env.ALGO_HOOKS,process.env.ALGO_ASSETS].filter(Boolean);
export async function launch(work,run){
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/empty'){
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><meta charset="UTF-8"><title>AlgoDig</title>');return;
    }
    const fixture=/^\/test\/(\d+\.(?:wav|bin))$/.exec(url.pathname);
    const name=fixture?fixture[1]:url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!name.startsWith('/')&&!name.includes('..')){
      for(const dir of fixture?[resolve(work,'validation')]:publicDirs){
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
      args:['--disable-background-networking','--disable-gpu','--renderer-process-limit=1','--disable-extensions']});
    const page=await browser.newPage({viewport:{width:1440,height:960},locale:'en-US',reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      return u.origin===url||['blob:','data:'].includes(u.protocol)?route.continue():route.abort();
    });
    page.on('pageerror',error=>console.error(error));
    await run(page,url,browser.version());
  }finally{
    await browser?.close();
    server.closeAllConnections();server.close();
  }
}
