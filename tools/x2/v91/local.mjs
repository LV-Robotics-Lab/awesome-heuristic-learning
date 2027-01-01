// One local, read-only test server and an isolated headless browser.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {extname,resolve,sep} from 'node:path';

const base=fileURLToPath(new URL('../../../docs/',import.meta.url));
const {chromium}=createRequire(import.meta.url)('playwright');
const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm',
  '.json':'application/json','.py':'text/plain','.html':'text/html','.css':'text/css',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'};
export async function local(files=[]){
  // DOCS and OVERLAY are optional when testing pending additions to another checkout.
  const paths=[process.env.OVERLAY,base,process.env.DOCS].filter(Boolean);
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    if(path==='favicon.ico'){res.writeHead(204);res.end();return}
    if(path==='test'){
      res.writeHead(200,{'Content-Type':'text/html'});res.end('<!DOCTYPE html><title>X2 test</title>');return;
    }
    if(!/^[a-zA-Z0-9_./@+-]+$/.test(path)||path.includes('..')){
      res.writeHead(400);res.end();return;
    }
    for(const root of (path.startsWith('private/')?files:paths)){
      const file=resolve(root,path.startsWith('private/')?path.slice(8):path);
      if(!file.startsWith(resolve(root)+sep))continue;
      const stat=statSync(file,{throwIfNoEntry:false});
      if(!stat?.isFile())continue;
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream',
        'Content-Length':stat.size,'Cache-Control':'no-store'});
      createReadStream(file).pipe(res);return;
    }
    res.writeHead(404);res.end();
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true,
      args:['--disable-background-networking','--disable-extensions','--renderer-process-limit=1','--js-flags=--wasm-num-compilation-tasks=1',
        '--num-raster-threads=1','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
    const page=await browser.newPage({viewport:{width:1440,height:940}});
    const errors=[];
    page.on('pageerror',err=>{errors.push(String(err));console.error(err)});
    page.on('console',msg=>{if(msg.type()==='error'||process.env.LOG)console.log(msg.text().slice(0,700))});
    page.on('response',r=>{if(!r.ok()&&!r.url().endsWith('/favicon.ico'))console.error(r.status(),r.url())});
    await page.goto(origin+'/test');
    return {origin,page,errors,version:browser.version(),async close(){
      try{await browser.close()}finally{server.close()}
    }};
  }catch(e){await browser?.close();server.close();throw e}
}
