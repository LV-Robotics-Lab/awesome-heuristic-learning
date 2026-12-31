// Execute the real gallery worker. Its only test-only command exports newly
// integrated states and actions; it cannot import or play a trajectory.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [, ,base,dir,...requested]=process.argv;
const start=new URL('lab/g1world/sources.json',base);
assert(['localhost','127.0.0.1','[::1]'].includes(start.hostname));
fs.mkdirSync(dir,{recursive:true});
const write=(file,data)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(data,null,1)+'\n');
const done=key=>fs.existsSync(path.join(dir,key+'.json'));
const all=[];
for(let seed=1;seed<=12;seed++)
  for(const mode of seed<9?['original','seated','gentle']:['original','gentle'])all.push(mode+'-'+seed);
for(const min of [220,300])for(let seed=min;seed<= (min===220?225:319);seed++)
  for(const mode of ['tactile','load_grip'])all.push(mode+'-'+seed);
const keys=(requested.length?requested:all).filter(k=>!done(k));
if(!keys.length)process.exit(0);
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--num-raster-threads=1','--disable-background-networking','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('requestfailed',r=>console.error(r.url().split('/').at(-1),r.failure()?.errorText));
  page.on('pageerror',e=>console.error(e.message?.slice(0,500)));
  page.on('console',m=>console.log(m.text().slice(0,600)));
  await page.goto(start.href);
  const started=Date.now();
  await page.exposeFunction('storeResult',(key,metrics,raw)=>{
    if(!keys.includes(key))throw Error('Unexpected case');
    const bytes=Buffer.from(raw,'base64');
    fs.writeFileSync(path.join(dir,key+'.bin'),bytes);
    write(key+'.json',metrics);
    console.log(Math.round((Date.now()-started)/100)/10,key,metrics.final.verified,metrics.final.gaps,
        metrics.final.peak,metrics.final.samples,metrics.final.controls.slice(0,12));
  });
  const report=await page.evaluate(async keys=>{
    const w=new Worker('./worker.js',{type:'module'});
    return await new Promise((resolve,reject)=>{
      const fail=e=>{w.terminate();reject(Error(e))};
      w.onerror=e=>fail(e.message);
      let runId=0,model=null,meta={},current,events,phases,marks;
      const summaries={};
      const key=()=>keys[runId];
      function nextRun(){
        const [mode,s]=key().split('-');
        const seed=Number(s);
        current={mode,seed};events=[];phases=[];marks=[];
        w.postMessage({type:runId?'reset':'boot',runId,mode,seed});
      }
      const phase=(v,t)=>{if(!phases.length||phases.at(-1)[0]!==v)phases.push([v,t])};
      w.onmessage=async({data:m})=>{
        try{
          if(m.type==='error')return fail(m.error);
          if(m.runId!==runId)throw Error('Stale request');
          if(m.type==='progress'){
            if(m.phase==='source'&&m.value.done%8===0)console.log('Verified '+m.value.done+' of '+m.value.count);
          }else if(m.type==='sources'){
            meta=m.versions;
          }else if(m.type==='model'){
            model=m.model;
            if(model.neq||model.dt!==1/600||model.nmesh!==49||model.nq<50)throw Error('MJCF');
            const {nbody,ngeom,nmesh,nq,nv,nu,dt}=model;
            const task=model.body_names.includes('box')?'carton':'cup';
            summaries[task]={nbody,ngeom,nmesh,nq,nv,nu,dt};
            console.log('model '+JSON.stringify(summaries[task]));
          }else if(m.type==='sample'){
            const f=m.data;
            if(f.mode!==current.mode||f.seed!==current.seed||m.actions.length!==model.nu||
               !m.pose.xyz.every(Number.isFinite)||!m.actions.every(Number.isFinite))throw Error('Bad sample');
            phase(f.phase,f.frame);
            for(const row of f.trace){
              if(row.lines.length)events.push(row.fn);
            }
            if(f.trace.length)marks.push([f.frame,f.trace.length,f.phase]);
            if(!f.final){
              const anchors=f.stop===336?[1,72,162,225,242,246,252,286,336]:
                [1,660,784,1145,1160,1225,1678,1861,2589,3333,3680,4379];
              const target=anchors.find(x=>x>f.frame);
              w.postMessage({type:'step',runId,n:target-f.frame,trace:true});
            }else{
              const functions=[...new Set(events)];
              const required=f.stop===336?['controller','Plan.target','IK.solve']:
                ['Transfer.act','Balance.arms_ik','Balance.sense','Balance.servo','audit_trial'];
              for(const fn of required)if(!functions.includes(fn))throw Error('Untraced '+fn+' · '+functions.join(','));
              if(f.mode==='load_grip'&&!functions.includes('LoadGrip.act'))throw Error('Missing intervention');
              current={...current,final:f.final,versions:meta,phases,functions,marks,nu:model.nu,nq:model.nq};
              w.postMessage({type:'compare',runId});
            }
          }else if(m.type==='checkpoints'){
            const {q,u}=m;
            const n=current.final.samples;
            if(q.length!==n*model.nq||u.length!==n*model.nu)throw Error('Bad checkpoint count');
            const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),
              v=>v.toString(16).padStart(2,'0')).join('');
            if(await digest(q)!==current.final.qpos||await digest(u)!==current.final.controls)
              throw Error('Exported series differ from the solver');
            const reader=new FileReader();
            const str=await new Promise((ok,err)=>{
              reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=err;
              reader.readAsDataURL(new Blob([q,u]));
            });
            await window.storeResult(key(),current,str);
            if(++runId===keys.length){w.terminate();resolve({meta,summaries,keys});return}
            nextRun();
          }
        }catch(e){fail(e.message)}
      };
      nextRun();
    });
  },keys);
  write('run-'+keys[0]+'.json',report)
}finally{await browser.close()}
