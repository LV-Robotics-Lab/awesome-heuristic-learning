// node tools/hopper/check.mjs fixtures [--scalar] [--count=100] [--rounds=r00,r01,r02,golf]
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
import {sources} from '../../docs/lab/hopper/sources.js';
import {hashes} from '../../docs/lab/hopper/hashes.js';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const root=fileURLToPath(new URL('../../',import.meta.url)),fixtures=resolve(process.argv[2]);
const count=Number(process.argv.find(k=>k.startsWith('--count='))?.slice(8)??100);
const rounds=(process.argv.find(k=>k.startsWith('--rounds='))?.slice(9)??'r00,r01,r02,golf').split(',');
const scalar=process.argv.includes('--scalar');
assert(count>=1&&count<=100&&Number.isInteger(count));
const server=createServer((req,res)=>{
  const rel=new URL(req.url,'http://localhost/').pathname;
  if(rel==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8">');return}
  if(!/^\/(?:tools\/hopper\/validate\.js|docs\/lab\/(?:hopper\/[a-zA-Z0-9_.-]+|(?:runner|calls|upstream)\.js|vendor\/(?:mj315\/(?:index|build)\.js|fma\.js)))$/.test(rel)){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':'application/octet-stream');
  try{res.end(readFileSync(join(root,rel)))}catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({
    channel:process.env.CHROME_CHANNEL??'chrome',headless:true,
    args:['--disable-gpu','--renderer-process-limit=1','--disable-background-networking']
  });
  const url='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage();
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
  await page.goto(url);
  const report={browser:browser.version(),upstream:sources.upstream,hashes,rounds:{}};
  for(const id of rounds){
    assert(Object.hasOwn(sources.policy,id));
    const raw=readFileSync(join(fixtures,id+'.json'));
    const expected=JSON.parse(raw).slice(0,count);
    const seeds=Array.from({length:count},(_,i)=>1000+i);
    assert.deepEqual(expected.map(r=>r.seed),seeds);
    const start=performance.now();
    const {rows,accelerated}=await page.evaluate(async({id,seeds,scalar})=>{
      const {record}=await import('/tools/hopper/validate.js');
      return record(id,seeds,scalar);
    },{id,seeds,scalar});
    const elapsedMs=Math.round(performance.now()-start);
    assert.equal(rows.length,count);
    const fields=Object.keys(expected[0]).filter(k=>!k.startsWith('published_'));
    const failures=[];
    for(const [i,row] of rows.entries()){
      const native=expected[i];
      assert.equal(native.published_match,true);
      assert.deepEqual(native.published_mismatches,[]);
      const misses=fields.filter(k=>JSON.stringify(row[k])!==JSON.stringify(native[k]));
      if(misses.length)failures.push({seed:row.seed,misses});
    }
    const digest=key=>createHash('sha256').update(rows.map(r=>r[key]).join('\n')).digest('hex');
    const summary=report.rounds[id]={accelerated,elapsedMs,count,actions:1000*count,callbacks:16000*count,
      success:rows.filter(r=>r.success).length,clean:rows.reduce((n,r)=>n+r.clean_flips,0),
      outcomes:rows.map(r=>[r.seed,r.crash_step,r.credited]),matches:count-failures.length,failures,
      series:Object.fromEntries(['full','states','actions','contacts'].map(k=>[k,digest(k)]))};
    console.error(id,summary.matches+'/'+count,'bit exact, '+summary.success+' success, '+summary.clean+' flips, '+elapsedMs+' ms');
    if(failures.length)process.exitCode=1;
  }
  console.log(JSON.stringify(report,null,2));
}finally{
  await browser?.close();
  server.closeAllConnections();server.close();
}
