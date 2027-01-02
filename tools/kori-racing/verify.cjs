// Launch from a local HTTP server with docs/ at the supplied URL.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {join}=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const [dir,root='http://127.0.0.1:8000/']=process.argv.slice(2);
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome',args:['--renderer-process-limit=1']});
 try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/kori-racing/LICENSE.txt',root).href);
  const seeds=await page.evaluate(async()=>{
    const sim=await import('./sim.js');
    const api=await sim.kernels(async name=>(await fetch(name)).arrayBuffer());
    window.job=async(seed,v)=>{
      const task=sim.begin(api,seed,v),{s}=task,frames=new Uint8Array(758000);
      while(!s.done){
        for(const op of sim.step(task))void op;
        const p=(s.t-1)*758;
        frames.set(task.pixels,p);
        frames.set(new Uint8Array(Float64Array.from(s.command).buffer),p+710);
        frames.set(new Uint8Array(s.state.buffer,s.state.byteOffset,24),p+734);
      }
      api.road.release();
      const digest=await crypto.subtle.digest('SHA-256',frames.subarray(0,s.t*758));
      return {seed,v,steps:s.t,lap:s.lap,score:+s.score.toFixed(2),
        sha256:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')};
    };
    return (await import('./seeds.js')).seeds;
  });
  assert.equal(seeds.length,100);
  assert.equal(new Set(seeds).size,100);
  const rows=[];
  for(const [i,seed] of seeds.entries())for(const v of i<24?[0,4]:[4]){
    const out=await page.evaluate(([s,v])=>window.job(s,v),[seed,v]);
    const base=join(dir,seed+'-'+v);
    const ref=JSON.parse(fs.readFileSync(base+'.json'));
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(base+'.bin')).digest('hex'),ref.sha256);
    for(const k of ['steps','lap','score','sha256'])assert.equal(out[k],ref[k],seed+' '+v+' '+k);
    assert.equal(+ref.published.seed,seed);
    assert.equal(+ref.published.version,v);
    assert.equal(fs.statSync(base+'.bin').size,out.steps*758);
    const published=+ref.published.lap===+out.lap&&+ref.published.steps===out.steps&&+ref.published.score===out.score;
    rows.push({...out,published});
    if(!published||rows.length%10===0)console.error(rows.length,seed,v,out.score,published);
  }
  assert.equal(rows.length,124);
  assert.ok(rows.every(r=>r.published),'Published results differ');
  const split=list=>({runs:list.length,laps:list.filter(r=>r.lap).length,decisions:list.reduce((n,r)=>n+r.steps,0),
    meanReturn:+(list.reduce((sum,r)=>sum+r.score,0)/list.length).toFixed(6)});
  const summary={pairedV0:split(rows.filter(r=>r.v===0)),pairedV4:split(rows.slice(0,48).filter(r=>r.v===4)),
    extraV4:split(rows.slice(48)),allV4:split(rows.filter(r=>r.v===4))};
  const assets=await page.evaluate(async()=>{
    const data={};
    for(const file of ['driver.py','run.py','driver.js','sim.js','sensor.wasm','../drive/road.wasm','../drive/car.js']){
      const bytes=await (await fetch(file)).arrayBuffer();
      data[file]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    }
    return data;
  });
  for(const [k,v] of Object.entries(assets))assert.equal(v,crypto.createHash('sha256').update(fs.readFileSync(join(__dirname,'../../docs/lab/kori-racing',k))).digest('hex'),k);
  console.log(JSON.stringify({commit:'1eee18e784b768a96a762386da5f245502f4fa72',browser:browser.version(),runs:rows.length,
    decisions:rows.reduce((s,r)=>s+r.steps,0),matchedPublished:rows.filter(r=>r.published).length,summary,assets,rows},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
