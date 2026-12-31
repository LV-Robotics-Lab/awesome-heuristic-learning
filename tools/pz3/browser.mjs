// Headless runner for the same worker modules as the gallery. This process
// never supplies frames, answers or recorded actions to the simulation.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright');
import assert from 'node:assert/strict';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
const [log,base='http://127.0.0.1:4292/',mode='sample']=process.argv.slice(2);
assert(log&&['sample','all','state','camera'].includes(mode));
const done=new Set(existsSync(log)?readFileSync(log,'utf8').trim().split('\n').filter(Boolean)
  .map(line=>JSON.parse(line).key):[]);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,args:[
  '--disable-gpu','--disable-software-rasterizer','--renderer-process-limit=1','--num-raster-threads=1',
  '--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const start=Date.now();
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('pageerror',e=>console.error(e.message));
  const url=new URL('pz3-test.html',base).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'}));
  await page.goto(url);
  const {keys,versions}=await page.evaluate(async()=>{
    const [{default:init},{verified},lib,{Runner},{default:manifest}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/pz3/index.js'),
      import('./lab/runner.js'),import('./lab/pz3/manifest.js')]);
    const r=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const mj=await init({wasmBinary}),py=await lib.controller();
    globalThis.play=async key=>{
      const scene=await lib.workcell({key}),sim=lib.simulation(mj,x=>x,scene,py,null);
      const run=new Runner(sim),counts=sim.lines.map(()=>0),d=sim.data;
      const physics=sim.lines.indexOf('mj_step(m, d)'),sensor=sim.lines.findIndex(x=>x.includes('foreground('));
      const shift=sim.lines.findIndex(x=>x.startsWith('if tick')),write=sim.lines.indexOf('d.ctrl[:] = out');
      let p=0,ops=0,move=0,at=null,rescan=null;
      try{
        while(!run.done){
          const time=d.time;
          if(!run.next())continue;
          const line=run.event.line;
          ops++;counts[line]++;
          if((line===physics)!==(d.time>time))throw Error('Physics mismatch on '+sim.lines[line]);
          if(line===physics)p++;
          if(line===shift)move=p+1;
          if(line===sensor&&p%325)throw Error('RGB schedule '+p);
          if(move&&line===sensor&&!rescan)rescan=p;
          if(!at&&sim.checkpoint())at={tick:p,line,text:run.event.value};
        }
        const {score,pz3,mask,piperStep}=sim.detail();
        if(p!==piperStep||p!==counts[write]||Math.abs(p*.002-d.time)>1e-7)throw Error('Physics count');
        if(!score||!['aoi','first','state'].includes(scene.revision))throw Error('Trial did not finish');
        if(scene.when&&move!==scene.when)throw Error('Missing move');
        if(scene.revision!=='state'){
          const expected=scene.revision==='first'?1:Math.ceil(p/325);
          if(pz3.scans!==expected||counts[sensor]!==expected||pz3.frames!==Math.ceil(p/25))
            throw Error(key+' RGB counts '+JSON.stringify([expected,pz3.scans,pz3.frames,counts]));
        }
        return {key,score,steps:p,ops,counts,move,at,rescan,scans:pz3.scans,decision:pz3.decision,mask,
          drift:pz3.shift?.drift};
      }finally{run.clear();sim.destroy()}
    };
    return {keys:manifest.runs.map(r=>r[0]),versions:py.versions};
  });
  console.log(browser.version(),versions,keys.length);
  const sample=[...keys.slice(0,6),'state-cube-21000-JEPA-normal','aoi-disturb-70-JEPA-normal',
    'state-jepa-410-BANANA-normal','aoi-jepa-1100-JEPA-wide','state-disturb-20002-JEPA-normal'];
  for(const key of new Set(mode==='sample'?sample:[...sample,...keys])){
    if(done.has(key)||mode==='state'&&!key.startsWith('state')||mode==='camera'&&key.startsWith('state'))continue;
    const row=await page.evaluate(key=>play(key),key);
    appendFileSync(log,JSON.stringify(row)+'\n');
    done.add(key);
    if(done.size<=11||done.size%10===0||done.size===keys.length||!row.score.passed)
      console.log(done.size,key,row.score.passed,row.score.reason||'',row.steps,row.scans,
                  row.score.max_error_mm,((Date.now()-start)/1000).toFixed(1));
  }
}finally{await browser.close()}
