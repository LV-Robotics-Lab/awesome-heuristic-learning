import {browserRun} from './serve.mjs';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const out=resolve(process.argv[2]||'browser.jsonl');
const seen=existsSync(out)?readFileSync(out,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x).id):[];
const count=Number(process.argv[3])||96;
const clock=Date.now();
await browserRun(async(page,base,chrome)=>{
  await page.exposeFunction('record',row=>{
    appendFileSync(out,JSON.stringify({chrome,...row})+'\n');
    console.log(row.id,row.seed,Math.round((Date.now()-clock)/1000)+'s',Object.values(row.rows).map(r=>r.steps).join(' '));
  });
  async function run(base,seen,count){
    const lab=base+'/lab/',dir=lab+'envpool/mass/';
    const [{Runner},{cases},{open,methods,reference},{experiment}]=await Promise.all([
      import(lab+'runner.js'),import(dir+'cases.js'),import(dir+'engine.js'),import(dir+'index.js')]);
    const signal=new AbortController().signal;
    const engine=await open(signal),reports=await reference(signal);
    // Alternate the first two starts so the default positive shift goes first.
    for(const spec of [cases[1],cases[0],...cases.slice(2)].slice(0,count)){
      if(seen.includes(spec.id))continue;
      const snapshots=Object.fromEntries(methods.map(m=>[m,[]]));
      const rows=engine.compare(spec,methods,(method,n,ctrl,q)=>{
        snapshots[method].push([...ctrl,...q]);
      });
      const evidence={};
      for(const method of methods){
        const task=experiment(engine,reports,method,en=>en),runner=new Runner(task);
        runner.reset(spec.seed);
        let changes=0,updates=0,off=0,gains=0,first=null,points=0,order=false,observed=false;
        const before=Array.from(task.data.qpos),mass=Array.from(task.model.body_mass),
          inertia=Array.from(task.model.body_inertia);
        let atSwitch,atTen;
        while(!runner.done){
          if(!runner.next())continue;
          const m=task.detail().mass;
          if(!Object.hasOwn(task.lines,runner.event.line))throw Error('line');
          if(m.last==='change'){
            changes++;
            if(m.steps!==spec.onset||Math.abs(task.data.time-m.steps*.008)>1e-10)throw Error('time');
            for(const [key,ref,skip] of [['body_mass',mass,1],['body_inertia',inertia,3]])
              if(ref.some((v,k)=>task.model[key][k]!==v*(k>=skip?spec.mass:1)))throw Error(key);
            atSwitch=[m.steps,m.ratio,m.estimate?.[0]];
          }
          if(m.last==='obs')observed=true;
          if(m.last==='measure')updates++;
          if(m.last==='fixed')off++;
          if(m.last==='gain')gains++;
          if(m.last==='command'){
            if(!observed)throw Error('No observation');
            order=true;observed=false;
            if(points++===0)first=Array.from(task.data.ctrl);
            if(m.steps===spec.onset+10)atTen=[m.steps,m.ratio,m.estimate?.[0],m.gain,m.active];
          }
          if(m.last==='physics'){
            if(!order)throw Error('No command');
            const expected=snapshots[method][points-1];
            if([...task.data.ctrl,...task.data.qpos].some((x,i)=>x!==expected[i]))throw Error('Action or state diverged');
            const names=runner.ops.at(-1).calls?.map(c=>c.path);
            if(!names?.includes('tick › integrate › mj_step'))throw Error('Untraced integration');
            order=false;
          }
        }
        const m=task.detail().mass,bare=rows[method];
        if(m.steps!==bare.steps||m.score!==bare.score||m.steps!==points||changes!==1||
          method==='fixed'&&(off!==m.steps-1||gains)||method==='adaptive'&&(gains!==m.steps-1||off))
          throw Error('Stepped and direct runs disagree '+JSON.stringify([method,m.steps,bare.steps,m.score,bare.score,changes,points,gains,off]));
        evidence[method]={before,first,changes,updates,gains,off,points,atSwitch,atTen};
      }
      postMessage({id:spec.id,seed:spec.seed,rows,evidence});
    }
  }
  const src='('+run.toString()+')(...'+JSON.stringify([base,seen,count])+').then(()=>postMessage({ok:true}),e=>postMessage({error:String(e)+(e.stack||"")}))';
  await page.route(base+'/test-worker.js',route=>route.fulfill({contentType:'text/javascript',body:src}));
  await page.evaluate(async()=>{
    const w=new Worker('/test-worker.js',{type:'module'});
    try{
      await new Promise((resolve,reject)=>{
        w.onmessage=async({data})=>{if(data.ok)resolve();else if(data.error)reject(new Error(data.error));else await window.record(data)};
        w.onerror=e=>reject(Error(e.message));
      });
    }finally{w.terminate()}
  });
});
