// Optional online test. A reserved HTTPS test origin serves the local, unpublished
// JS. Chrome itself sends cross-origin GETs to the real CDNs with normal TLS.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launch} from './context.mjs';
const origin='https://golf-check.invalid',path='/awesome-heuristic-learning/lab/';
const {browser,ctx,page,errors}=await launch();
const hosts=['cdn','gcore','fastly'].map(h=>h+'.jsdelivr.net');
const skip=Number(process.argv[2]||0);
if(![0,1,2].includes(skip))throw Error('Number of primary hosts to disable: 0, 1 or 2');
const network=[];
try{
  await ctx.route(origin+'/**',async r=>{
    const name=new URL(r.request().url()).pathname.slice(path.length);
    if(name==='')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated runtime check</title>'});
    if(!['py312.js','upstream.js','test.js'].includes(name))return r.abort();
    const body=name==='test.js'?
      "import {loadPy312} from './py312.js';try{const py=await loadPy312();self.postMessage(py.runPython('import sys,numpy as np;sys.version.split()[0]+\" / \"+np.__version__+\" / \"+str(int(np.arange(3).sum()))'))}catch(e){self.postMessage('Failed: '+String(e))}":
      await readFile(new URL('../../docs/lab/'+name,import.meta.url),'utf8');
    return r.fulfill({contentType:'text/javascript',body});
  });
  for(const host of hosts.slice(0,skip))await ctx.route('https://'+host+'/**',r=>r.abort('internetdisconnected'));
  ctx.on('response',r=>{
    const u=new URL(r.url());
    if(!hosts.includes(u.hostname))return;
    const v=[u.hostname,u.pathname.split('/').at(-1),r.status(),r.headers()['access-control-allow-origin']];
    network.push(v);console.log(v.join(' '));
  });
  ctx.on('requestfailed',r=>console.log('Request failed',new URL(r.url()).hostname,r.failure()?.errorText));
  await page.goto(origin+path);
  const version=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const worker=new Worker('./test.js',{type:'module'});
    worker.onerror=e=>reject(Error(e.message));
    worker.onmessage=e=>{worker.terminate();resolve(e.data)};
  }));
  console.log('Chrome',browser.version(),'·',version);
  assert.equal(version,'3.12.1 / 1.26.4 / 3');
  assert.equal(network.length,6);
  assert(network.every(([host,,status,allow])=>hosts.includes(host)&&status===200&&(allow==='*'||allow===origin)));
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
