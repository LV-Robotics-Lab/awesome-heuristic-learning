// Local-only fixture server for browser tests. Serve just docs/, optionally
// resolving missing files from an existing read-only checkout.
import {createServer} from 'node:http';
import {createReadStream,existsSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {extname,resolve,sep} from 'node:path';
import {createRequire} from 'node:module';

const here=fileURLToPath(new URL('../../docs/',import.meta.url));
const types={
  '.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.wav':'audio/wav',
  '.wasm':'application/wasm','.json':'application/json','.py':'text/plain',
};
export async function launch(){
  const roots=[process.env.KWS_OVERLAY,here,process.env.AHL_DOCS].filter(Boolean).map(s=>resolve(s)+sep);
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
  const server=createServer((req,res)=>{
    const name=new URL(req.url,'http://localhost/').pathname;
    if(name==='/__kws__.html'){
      res.setHeader('content-type','text/html');res.end('<!doctype html><title>KWS verification</title>');return;
    }
    const files=roots.map(root=>resolve(root,'.'+(name==='/'?'/index.html':name)));
    const path=files.find((p,i)=>p.startsWith(roots[i])&&existsSync(p)&&statSync(p).isFile());
    if(!path){res.writeHead(404);res.end();return}
    res.setHeader('content-type',types[extname(path)]||'application/octet-stream');
    res.setHeader('cache-control','no-store');
    createReadStream(path).on('error',e=>res.destroy(e)).pipe(res);
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  const origin='http://127.0.0.1:'+server.address().port;
  const errors=[];
  let browser;
  async function close(){try{await browser?.close()}finally{server.closeAllConnections();server.close()}}
  try{
    browser=await chromium.launch({channel:process.env.KWS_CHROME||'chrome',headless:true,
      args:['--disable-gpu','--disable-software-rasterizer','--disable-background-networking',
        '--disable-component-update','--no-first-run','--disable-sync','--renderer-process-limit=1',
        '--num-raster-threads=1','--disk-cache-size=262144','--js-flags=--wasm-num-compilation-tasks=1']});
    const page=await browser.newPage({viewport:{width:1360,height:960},reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const u=route.request().url();
      return u.startsWith(origin+'/')?route.continue():route.abort();
    });
    return {browser,page,origin,errors,close};
  }catch(e){await close();throw e}
}
