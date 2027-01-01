// Run the actual public worker modules in Chromium without a network dependency.
// Usage: node browser.mjs URL PEN_SPIN_CHECKOUT OUTPUT [TABCDE|mini|decisions] [group...]
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync,appendFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [site,source,out,which='TADEBC',...only]=process.argv.slice(2);
const root=new URL(site);
if(!['127.0.0.1','localhost','[::1]'].includes(root.hostname))throw Error('Serve docs locally');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--disable-gpu','--disable-software-rasterizer','--disable-background-networking',
  '--disable-extensions','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const home=new URL('fingers-check.html',root);
  const plan=JSON.parse(readFileSync(new URL('../../../docs/lab/pen/fingers/plan.json',import.meta.url)));
  const files=new Map(Object.keys(plan.scripts).map(f=>[
    new URL('media/sources/finger-lengths/'+f+'.txt',root).href,
    join(source,'runtime/policies',f)
  ]));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==root.origin)return r.abort();
    if(url.href===home.href)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Dex5-S test</title>'});
    if(files.has(url.href))return r.fulfill({contentType:'text/plain',body:readFileSync(files.get(url.href))});
    return r.continue();
  });
  await page.goto(home.href);
  const environment=await page.evaluate(async()=>{
    const [src,{simulation},scene,engine,{Runner}]=await Promise.all([
      import('./lab/pen/fingers/inputs.js'),import('./lab/pen/fingers/index.js'),
      import('./lab/pen/index.js?v=paired1'),import('./lab/vendor/mj315/index.js?v=contacts'),
      import('./lab/runner.js')]);
    const {signal}=new AbortController();
    const [py,{plan,lookup},thin,wide,binary]=await Promise.all([
      src.controller(signal),src.inputs(signal),scene.sceneBytes(signal,false),
      scene.sceneBytes(signal,true),engine.solver(signal)]);
    const cache=new Map();
    const hash=async arr=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',arr)),x=>x.toString(16).padStart(2,'0')).join('');
    let sim,key;
    window.caseRun=async({group,seed,check,decisions=false})=>{
      if(group!==key){
        sim?.destroy();
        const cfg=src.group(plan,group);
        const {bin,lengths}=await src.hand(cfg,cfg.wide?wide:thin);
        if(!cache.has(cfg.file))cache.set(cfg.file,await py.open(cfg));
        sim=simulation(engine.world(binary,bin),cfg,cache.get(cfg.file),lookup,lengths,en=>en);
        key=group;
      }
      const runner=new Runner(sim);
      runner.reset(seed);
      const q=sim.data.qpos.slice(),ctrl=sim.data.ctrl.slice();
      const same=(a,b,line)=>{for(let j=0;j<a.length;j++)if(a[j]!==b[j])throw Error('State mutation at '+line)};
      const visits=[],paths=new Set();
      let writes=0,physics=0,reads=0,judgments=0;
      if(decisions){
        while(!sim.decision())runner.step();
      }else if(check){
        while(!runner.done){
          if(!runner.next())continue;
          const i=runner.event.line,txt=sim.lines[i];
          if(txt.startsWith('mj_step(')){physics++;q.set(sim.data.qpos)}
          else same(q,sim.data.qpos,txt);
          if(txt.startsWith('data.ctrl')){writes++;ctrl.set(sim.data.ctrl)}
          else same(ctrl,sim.data.ctrl,txt);
          if(txt.startsWith('e = drop'))reads++;
          if(txt.startsWith('passed ='))judgments++;
          if(Math.abs(physics*.005-sim.data.time)>1e-8)throw Error('Clock mismatch');
          for(const op of runner.ops.at(-1)?.calls||[])paths.add(op.path);
          if(sim.guide.at[i]&&sim.guide.at[i]!==visits.at(-1))visits.push(sim.guide.at[i]);
        }
        if(reads!==1||judgments!==1||physics!==sim.result().steps||writes!==Math.ceil(physics/4))throw Error('Trace mismatch');
        if(![...paths].some(p=>p.includes('play › int'))||!paths.has('tick › mj_step'))throw Error('Missing interpreter or physics calls');
      }else while(!runner.done)runner.next();
      const answer=sim.decision(),score=sim.result();
      if(check&&!decisions){
        const a=answer.lines,b=visits.slice(group.endsWith('s')?0:1);
        if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Branch mismatch '+JSON.stringify([a,b]));
      }
      const sequence=await hash(Float64Array.from(answer.chosen.flatMap(p=>answer.targets[p])));
      return {hold:answer.hold,sequence,score,visits,paths:[...paths],physics,writes};
    };
    return {browser:navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],fused:!!binary.probe,python:py.version};
  });
  console.log(environment);
  const start=Date.now();
  const mini=which==='mini',decisions=which==='decisions';
  const splits=mini?'T':decisions?'TABCDE':which;
  const n=mini?1:plan.size;
  let trials=0;
  for(const split of splits){
    if(!plan.splits.includes(split))throw Error('Invalid split');
    const order=Object.keys(plan.groups).filter(k=>!only.length||only.includes(k));
    const tier=k=>k.endsWith('t')||k[1]==='3'||k[1]==='0'?0:1;
    for(const group of order.sort((a,b)=>tier(a)-tier(b)||a.localeCompare(b))){
      const dest=join(out,group+'-'+split+'.csv');
      if(existsSync(dest)){
        if(readFileSync(dest,'utf8').trim().split('\n').length!==n+1)throw Error('Unexpected output file '+dest);
        continue;
      }
      const tmp=dest+'.tmp';
      writeFileSync(tmp,'group,split,seed,hold,sequence,passed,turns,touch,floor,end,warning\n');
      let wins=0;
      for(let i=0;i<n;i++){
        while(existsSync(join(out,'pause')))await sleep(1000);
        const seed=plan.first+plan.size*plan.splits.indexOf(split)+i;
        const result=await page.evaluate(x=>window.caseRun(x),{group,seed,check:i===0,decisions});
        const {score:s,hold,sequence}=result;
        if(!i)writeFileSync(join(out,group+'-'+split+'.json'),JSON.stringify({environment,group,seed,...result})+'\n');
        const arr=[group,split,seed,hold,sequence];
        if(s){arr.push(+s.passed,s.turns.toFixed(4),s.touch,s.ground,s.steps,+s.warning);wins+=Number(s.passed)}
        appendFileSync(tmp,arr.join(',')+'\n');trials++;
      }
      renameSync(tmp,dest);
      console.log(group,split,wins,n,trials,((Date.now()-start)/1000).toFixed(1)+' s');
    }
  }
}finally{await browser.close()}
