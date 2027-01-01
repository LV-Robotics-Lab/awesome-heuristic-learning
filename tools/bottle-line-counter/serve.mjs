// Local test runner. The input frames and the model live on this origin.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {once} from 'node:events';
import {extname,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
  '.wasm':'application/wasm','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml',
  '.png':'image/png','.json':'application/json','.txt':'text/plain','.py':'text/plain'};
const dirs=[resolve(import.meta.dirname,'../../docs'),process.env.BOTTLE_INJECT,process.env.BOTTLE_STATIC].filter(Boolean);
export async function browserRun(run){
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(path==='/empty')return res.writeHead(200,{'Content-Type':mime['.html']}).end('<!doctype html><title>Bottle counting</title>');
    const name=path==='/'?'index.html':path.slice(1);
    if(!name.startsWith('/')&&!name.includes('..')){
      for(const dir of dirs){
        const file=resolve(dir,name),stat=statSync(file,{throwIfNoEntry:false});
        if(stat?.isFile()){
          res.writeHead(200,{'Content-Length':stat.size,'Content-Type':mime[extname(file)]||'application/octet-stream'});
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
    const base='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,...(process.env.CHROME?{executablePath:process.env.CHROME}:{} ),
      args:['--disable-extensions','--disable-background-networking','--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
    const page=await browser.newPage({viewport:{width:1460,height:920},deviceScaleFactor:1});
    page.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.error(msg.text().slice(0,300))});
    page.on('pageerror',e=>console.error(e.message));
    await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    await page.goto(base+'/empty');
    await run(page,base,browser.version());
  }finally{await browser?.close();server.closeAllConnections();server.close()}
}
