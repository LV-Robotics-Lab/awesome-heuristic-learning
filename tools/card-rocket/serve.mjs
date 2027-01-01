// Local test runner. Use a private checkout for pinned CARD sources.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {createReadStream,readFileSync,statSync} from 'node:fs';
import {once} from 'node:events';
import {extname,resolve} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
  '.wasm':'application/wasm','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml',
  '.png':'image/png','.json':'application/json','.txt':'text/plain','.py':'text/plain'};
const dirs=[process.env.CARD_HOOKS,resolve(import.meta.dirname,'../../docs'),process.env.CARD_DOCS].filter(Boolean);
export async function browserRun(run){
  if(!process.env.CARD_SRC)throw Error('Set CARD_SRC to the pinned upstream CARD root');
  const source=readFileSync(resolve(import.meta.dirname,'../../docs/lab/rocket/source.js'),'utf8');
  const assets=[...source.matchAll(/'([^']+)':'([a-f0-9]{64})'/g)];
  assets.push([null,'rocket-chairs/app.js','b3b6523f2fb9a44f123412dbf9fe9808fc7e7b62969aa00bcb14dc9beecb91ab'],
    [null,'inhand/mujoco.js','1106d016c5e93b60281736872a2f19269434ce6c86dfffa0c155be5f0fdac08b']);
  if(assets.length!==6)throw Error('Expected six checksums');
  for(const [,name,sha] of assets){
    const file=readFileSync(resolve(process.env.CARD_SRC,name));
    if(createHash('sha256').update(file).digest('hex')!==sha)throw Error('Unexpected digest for '+name);
  }
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(path==='/empty')return res.writeHead(200,{'Content-Type':mime['.html']}).end('<!doctype html><title>CARD Rocket Chairs</title>');
    // Only expose the checked original simulation class, before the bundled
    // Three.js renderer and startup code. Leave the upstream physics, policy,
    // scene generator and scoring functions unchanged.
    if(path==='/rocket-chairs/app.js'){
      const file=readFileSync(resolve(process.env.CARD_SRC,'rocket-chairs/app.js'),'utf8');
      const boundary=file.indexOf('var Zn={LEFT');
      if(boundary<0)return res.writeHead(404).end();
      return res.writeHead(200,{'Content-Type':mime['.js']}).end(file.slice(0,boundary)+'export {Di,B0};');
    }
    const key=path.replace(/^\/(?:media\/sources\/card\/)?/,'');
    const match=assets.some(([,file])=>file===key);
    const name=match?key:path==='/'?'index.html':path.slice(1);
    if(!name.startsWith('/')&&!name.includes('..')){
      for(const dir of match?[process.env.CARD_SRC].filter(Boolean):dirs){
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
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,
      args:['--disable-extensions','--disable-background-networking','--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
    const page=await browser.newPage({viewport:{width:1460,height:920},deviceScaleFactor:1});
    page.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.error(msg.text().slice(0,300))});
    page.on('pageerror',e=>console.error(e.message));
    await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    await page.goto(base+'/empty');
    await run(page,base,browser.version());
  }finally{await browser?.close();server.closeAllConnections();server.close()}
}
