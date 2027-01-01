// Run the actual gallery task. The native arrays only enter this separate
// comparator and a second, fixed-input policy, never the live solver.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,dir]=process.argv.slice(2);
if(!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/$/.test(site)||!dir)
  throw Error('node browser.mjs http://127.0.0.1:4292/ /path/to/native-run');
const sha=x=>createHash('sha256').update(x).digest('hex');
const json=k=>JSON.parse(readFileSync(join(dir,k+'.json')));
const identity=sha(Buffer.concat([
  'twintable/index.js','twintable/guide.js','twintable/controller.js','twintable/manifest.js',
  'twintable/camera.js','twintable/bridge.py.txt','twintable/mj.py.txt','twintable/world.js',
  'twintable/settings.js','vendor/mj42/init.js','vendor/mj42/mujoco.bin','runner.js','calls.js'
].map(name=>readFileSync(new URL('../../docs/lab/'+name,import.meta.url)))));
const plan=json('plan');

async function worker(host){
  const fail=e=>postMessage({err:String(e?.stack||e)});
  try{
    const l=host+'lab/';
    const [{Runner},{assemble},{control},{default:load}]=await Promise.all([
      import(l+'runner.js'),import(l+'twintable/index.js'),import(l+'twintable/controller.js'),
      import(l+'vendor/mj42/init.js')
    ]);
    const inflate=async body=>new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await load({wasmBinary:await inflate((await fetch(l+'vendor/mj42/mujoco.bin')).body)});
    const probe={};
    const driver=await control(mj,new AbortController().signal,probe);
    const file=s=>inflate(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream());
    const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      x=>x.toString(16).padStart(2,'0')).join('');
    const compare=(a,b,index,stat)=>{
      stat.n++;
      if(index+a.length>b.length)return;
      stat.paired++;
      let err=0;
      for(let j=0;j<a.length;j++)err=Math.max(err,Math.abs(a[j]-b[index+j]));
      if(!Number.isFinite(err))throw Error('Non-finite comparison');
      if(err===0)stat.exact++;
      if(err<=1e-10)stat.close++;
      if(err>1e-8&&stat.first==null)stat.first=stat.paired;
      stat.max=Math.max(stat.max,err);
    };
    const stats=()=>({n:0,paired:0,exact:0,close:0,max:0,first:null});
    async function run({native,blobs}){
      const {meta,nq,nv}=native,key=meta.key;
      const bins=await Promise.all(['states','actions','images'].map(async name=>{
        const raw=await file(blobs[name]);
        if(await hash(raw)!==native.blobs[name])throw Error('Native array mismatch '+name);
        return raw;
      }));
      const states=new Float64Array(bins[0]),actions=new Float64Array(bins[1]),frames=new Uint8Array(bins[2]);
      const statsQ=stats(),statsV=stats(),fixed=stats(),closed=stats();
      const rgb={n:0,paired:0,exact:0,different:0,peak:0};
      let pos=0,vec=0,raw=null,visits=0,firstStep=null,maxCentre=0;
      const calls={},entries={},rows={},evidence={};
      probe.step=(tick,d,count)=>{
        if(count===4){
          const target=d.ctrl;
          if(!raw)throw Error('Missing command');
          let delta=0;
          for(let j=0;j<16;j++){
            const channel=j%8;
            const expected=raw[Math.floor(j/8)][Math.min(channel,6)]*(channel>=3&&channel<6?1:.001);
            delta=Math.max(delta,Math.abs(expected-target[j]));
          }
          if(delta!==0)throw Error('Actuator forwarding changed by '+delta);
          raw=null;
        }
        if(pos<states.length&&states[pos]===tick){
          compare(d.qpos,states,pos+1,statsQ);
          for(let start=16;start+7<=nq;start+=7){
            const err=Math.hypot(...[0,1,2].map(k=>d.qpos[start+k]-states[pos+1+start+k]));
            maxCentre=Math.max(maxCentre,err);
          }
          compare(d.qvel,states,pos+1+nq,statsV);
          pos+=1+nq+nv;
        }
        if(firstStep==null)firstStep=tick;
      };
      const masks=[];
      probe.masks=bits=>masks.push(hash(bits));
      probe.photo=pixels=>{
        const j=rgb.n++*pixels.length;
        if(j+pixels.length>frames.length)return;
        rgb.paired++;
        let n=0;
        for(let i=0;i<pixels.length;i+=3){
          if(pixels[i]!==frames[j+i]||pixels[i+1]!==frames[j+i+1]||pixels[i+2]!==frames[j+i+2])n++;
        }
        if(!n)rgb.exact++;
        rgb.different+=n;rgb.peak=Math.max(rgb.peak,n);
      };
      const task=assemble({driver,options:meta,observe(event){
        const [kind,n,v,extra,path]=event;
        if(kind==='target'){
          raw=v;
          compare(v[0].concat(v[1]),actions,vec,closed);vec+=14;
        }
        if(kind==='branch'){
          const flag=n+'/'+v;rows[flag]=(rows[flag]||0)+1;
        }
        if(!evidence[kind])evidence[kind]=[n,path];
      }});
      const runner=new Runner(task);
      const origin=await hash(new TextEncoder().encode(driver.sources[
        {before:'old.py',after:'policy.py',idle:'base.py'}[meta.revision]]));
      if(native.source!==origin)throw Error('Policy digest changed');
      if(driver.sim.meta.nq!==nq||driver.sim.meta.nv!==nv)throw Error('Unexpected model shape');
      while(!runner.done){
        if(!runner.next())continue;
        if(++visits>100000)throw Error('Too many operations');
        const op=runner.ops.at(-1);
        if(!op.owner.includes('trial'))throw Error('Missing traced frame');
        for(const c of op.calls||[])calls[c.path]=(calls[c.path]||0)+c.n;
        entries[op.owner]=(entries[op.owner]||0)+1;
      }
      const result=task.result(),first=driver.sim.first;
      if(result.images!==rgb.n||result.ticks!==closed.n||firstStep!==1||
        !Object.values(entries).length||!Object.keys(calls).some(k=>k.endsWith('policy')))
        throw Error('Trace or command count mismatch at '+key);
      const maskHashes=await Promise.all(masks);
      if(maskHashes.length!==rgb.n)throw Error('Unmatched mask count at '+key);
      rgb.maskSets=maskHashes.filter((x,i)=>x===native.masks[i]).length;
      const input=driver.same(meta.revision,frames);
      for(let j=0;j<actions.length&&j<input.length;j+=14)
        compare(input.subarray(j,j+14),actions,j,fixed);
      return {meta,verdict:result,first,rgb,closed,fixed,position:statsQ,velocity:statsV,visits,
              integrated:driver.sim.now,maxCentre,calls,entries,rows,evidence};
    }
    self.onmessage=async({data})=>{try{postMessage(await run(data))}catch(e){fail(e)}};
    postMessage({versions:driver.versions});
  }catch(e){fail(e)}
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--disable-extensions','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(120000);
  await page.goto(site+'lab/twintable/manifest.js');
  const env=await page.evaluate(([fn,base])=>new Promise((ok,no)=>{
    const w=new Worker(URL.createObjectURL(new Blob(['('+fn+')('+JSON.stringify(base)+')'],
      {type:'text/javascript'})),{type:'module'});
    window.tw=w;
    w.onmessage=e=>e.data.err?no(Error(e.data.err)):ok(e.data);
    w.onerror=e=>no(Error(e.message));
  }),[worker.toString(),site]);
  Object.assign(env,{identity,chrome:browser.version(),commit:plan.commit});
  console.log(env);
  const start=performance.now();
  for(const [i,meta] of plan.items.entries()){
    const native=json(meta.key+'.native');
    const target=join(dir,meta.key+'.chrome.json'),ref=sha(JSON.stringify(native));
    assert.deepEqual(native.meta,meta);
    if(existsSync(target)){
      const old=JSON.parse(readFileSync(target));
      if(old.ref===ref&&old.env.identity===identity&&old.env.chrome===env.chrome)continue;
    }
    const blobs={};
    for(const name of Object.keys(native.blobs))blobs[name]=readFileSync(
      join(dir,meta.key+'.'+name+'.gz')).toString('base64');
    const result=await page.evaluate(data=>new Promise((ok,no)=>{
      const w=window.tw;
      w.onmessage=e=>e.data.err?no(Error(e.data.err)):ok(e.data);
      w.onerror=e=>no(Error(e.message));w.postMessage(data);
    }),{native,blobs});
    writeFileSync(target+'.tmp',JSON.stringify({ref,env,...result},null,2)+'\n');
    renameSync(target+'.tmp',target);
    const {verdict:v,rgb,closed,fixed}=result;
    console.log((i+1)+'/'+plan.items.length,meta.key,v.reason,v.ticks,rgb.exact+'/'+v.images,
      'Δcmd',closed.max.toExponential(2),'fixed',fixed.max.toExponential(2),
      ((performance.now()-start)/1000).toFixed(1)+'s');
  }
}finally{await browser.close()}
