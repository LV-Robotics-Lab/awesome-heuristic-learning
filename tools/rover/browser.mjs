// Compare a clean build and a tapped build, entirely in Chrome.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {trials,key} from './bench.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]),work=path.resolve(process.argv[3]);
if(!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Expected local preview');
const output=path.join(work,'chrome.jsonl');
const done=new Set(fs.existsSync(output)?fs.readFileSync(output,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x).case):[]);
const all=trials(),start=Date.now();
const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
try {
  const p=await b.newPage();
  await p.route('**/test/plain',r=>r.fulfill({path:path.join(work,'plain/app.wasm'),contentType:'application/wasm'}));
  await p.route('**/test/probed',r=>r.fulfill({path:path.join(work,'trace/app.wasm'),contentType:'application/wasm'}));
  await p.route('**/test/bench.js',r=>r.fulfill({path:fileURLToPath(new URL('./bench.mjs',import.meta.url)),contentType:'application/javascript'}));
  await p.route('**/test/app',r=>r.fulfill({body:'<title>Rover test</title>',contentType:'text/html'}));
  await p.goto(new URL('./test/app',base).href);
  await p.evaluate(async base=>{
    const {launch}=await import(new URL('lab/rover/compile.js',base));
    const {scratch}=await import(new URL('lab/rover/fs.js',base));
    const {describe,key}=await import(new URL('test/bench.js',base));
    const module=s=>WebAssembly.compileStreaming(fetch(new URL('test/'+s,base)));
    const [plain,probed]=await Promise.all([module('plain'),module('probed')]);
    const pins=await (await fetch(new URL('lab/rover/pins.json',base))).json();
    const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
      .map(x=>x.toString(16).padStart(2,'0')).join('');
    if(await hash(await (await fetch(new URL('test/probed',base))).arrayBuffer())!==pins.output)throw Error('Fingerprint mismatch');
    globalThis.run=async q=>{
      const args=['muse',JSON.stringify(q)];
      const [raw,tape]= (await launch(probed,args,scratch())).split('\n');
      const ref=await launch(plain,args,scratch());
      if(raw!==ref)throw Error(key(q)+' diverged after instrumentation');
      return describe(q,JSON.parse(raw),JSON.parse(tape),await hash(new TextEncoder().encode(raw)));
    };
  },base.href);
  for(const q of all.slice(0,+process.argv[4]||all.length)){
    if(done.has(key(q)))continue;
    while(fs.existsSync(path.join(work,'pause')))await delay(1000);
    const r=await p.evaluate(q=>run(q),q);
    fs.appendFileSync(output,JSON.stringify(r)+'\n');
    done.add(key(q));
    if(done.size%10===0||done.size===all.length)console.log(done.size,all.length,key(q),Math.round((Date.now()-start)/1000));
  }
}finally{await b.close()}
