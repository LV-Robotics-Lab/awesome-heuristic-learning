// First run the actual gallery with no native observations, labels or actions.
// Only once the live runner has finished can the page pass in the native frames
// for two independent diagnostics. Neither diagnostic feeds the simulation.
import {createRequire} from 'node:module';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [root,dir,lo='0',hi='Infinity']=process.argv.slice(2);
if(!dir)throw Error('Use a local gallery URL and a native working directory');
const base=new URL('lab/',root).href,origin=new URL(base).origin;
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname))throw Error('Use loopback');
const plan=JSON.parse(readFileSync(join(dir,'plan.json')));
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});

async function trial({base,layout,arm,revision}){
  const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n=>n.toString(16).padStart(2,'0')).join('');
  const [{Runner},{load},{settings},{default:init},r]=await Promise.all([
    import(base+'runner.js'),import(base+'gerald/index.js'),import(base+'gerald/trials.js'),
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),options=settings(new URLSearchParams({layout,arm,revision}));
  if(options.layout!==layout||options.arm!==arm||revision!==options.revision)throw Error('URL mismatch');
  const task=await load({mj,options}),runner=new Runner(task);
  const images=[],cameras=[],observations=[],ctrl=new Float64Array(30000*14);
  const idx=task.indices,paths=new Set(),rgb=['head','wrist0','wrist1'];
  let count=0,physical=0,branch=null;
  const raw=task.raw.split('\n'),source=task.source;
  while(!runner.done){
    runner.step();
    if(runner.done)break;
    const op=runner.ops.at(-1),line=runner.event.line;
    if(line===idx.see){
      const p=task.detail().paired;
      if(!p.pixels||p.pixels.length!==230400||p.at!==count)throw Error('RGB timing');
      images.push(p.pixels);cameras.push([rgb.indexOf(p.which),count]);
    }
    if(line===idx.mask){
      const p=task.detail().paired,obs=p.masks[0];
      if(p.masks.length!==1||obs.at!==count||!p.visits.includes(obs.line)||
         !p.visits.includes(obs.route)||!raw[obs.line-1].trimStart().startsWith('return '))
        throw Error('Unobserved mask return or caller');
      if(!op.calls?.some(c=>c.path.endsWith(' › '+obs.fn)))
        throw Error('Missing Python stack for '+obs.fn);
      for(const c of op.calls){
        if(c.path.endsWith(' › '+obs.fn)||c.path.endsWith(' › na'))paths.add(c.path);
      }
      const {bits,rgb:input,...info}=obs;
      if(!input.every((v,i)=>images.at(-1)[i]===v))throw Error('Mismatched RGB');
      const totals=[0,0,0,0];
      for(const flags of bits)if(flags&64)for(let k=0;k<4;k++)if(flags&(2<<k))totals[k]++;
      if(!totals.every((n,k)=>n===info.counts[k]))throw Error('Mask counts');
      observations.push({...info,hash:await hash(bits.map(v=>v&63))});
      if(p.branch)branch=p.branch;
    }
    if(line===idx.ctrl){ctrl.set(task.data.ctrl,count*14);count++}
    if(line===idx.step)physical++;
  }
  const p=task.detail().paired,res=task.result();
  if(count!==res.steps||physical!==count||p.steps!==count||p.frames.reduce((a,b)=>a+b)!==images.length)
    throw Error('Control / physics / camera count');
  if(revision==='adapt'&&observations.length!==images.length)throw Error('Missing ea() result');
  if(revision==='adapt'&&!Array.from(paths).some(c=>c.endsWith('ea › na')))throw Error('Missing cleanup');
  branch=p.branch||branch;
  if(branch&&!raw[branch.line-1].trim())throw Error('Branch line mismatch');
  const commands=ctrl.subarray(0,14*count);
  const out={task:options.task,layout,seed:p.seed,arm,revision,source,look:p.look,
    score:res,steps:count,ok:!!res.success,err:res.error||'',fault:res.error?p.line:null,branch,cameras,
    calls:Array.from(paths),observations,commands:await hash(commands),
    images:await hash(await new Blob(images).arrayBuffer())};
  task.dispose();
  const native=await new Promise(resolve=>{
    self.onmessage=e=>resolve(e.data);
    postMessage({finished:true});
  });
  if(!native)return out;
  const inflate=async(data,digest)=>{
    const stream=new Blob([Uint8Array.fromBase64(data)]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes=await new Response(stream).arrayBuffer();
    if(await hash(bytes)!==digest)throw Error('Native input checksum');
    return bytes;
  };
  const frames=new Uint8Array(await inflate(native.rgb,native.meta.images));
  const targets=new Float64Array(await inflate(native.ctrl,native.meta.commands));
  // Compare camera frames only on matching (request number, camera, step).
  const aligned=[];
  for(const [i,[cam,step]] of cameras.entries()){
    const other=native.meta.cameras[i];
    if(!other||other[0]!==cam||other[1]!==step)continue;
    let err=0,diff=0;
    for(let j=0;j<230400;j++){
      const d=images[i][j]-frames[i*230400+j];
      err+=Math.abs(d);diff+=Number(d!==0);
    }
    aligned.push({i,cam,step,diff,mae:err/230400});
  }
  out.aligned=aligned;
  out.initial=0;
  while(out.initial<Math.min(count,native.meta.steps)){
    const a=14*out.initial;
    if(commands.subarray(a,a+14).some((v,i)=>Math.abs(v-targets[a+i])>1e-9))break;
    out.initial++;
  }
  // Fixed-image diagnostic, outside the closed-loop task. Use a fresh CPython
  // interpreter and the same checked plaintext. Stop on a camera mismatch.
  const [{runtime},{plaintext}]=await Promise.all([
    import(base+'jepa2265/source.js'),import(base+'gerald/source.js')]);
  const py=await runtime();
  py.FS.writeFile('/policy.py',await plaintext(revision,new AbortController().signal));
  py.FS.writeFile('/images',frames);
  py.FS.writeFile('/commands',new Uint8Array(targets.buffer));
  py.FS.writeFile('/schedule',JSON.stringify(native.meta.cameras));
  out.fixed=JSON.parse(py.runPython(native.check));
  // Only disputed rows get a second, reverse test. Save the exact live
  // worker bytes outside the website for the native policy-only comparison.
  if(native.capture){
    async function zip(parts){
      const stream=new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer()).toBase64();
    }
    out.capture={images:await zip(images),commands:await zip([commands])};
  }
  return out;
}

const check=String.raw`import json, hashlib, platform
import numpy as np
from pathlib import Path
scope={'__name__':'program'}
exec(compile(Path('/policy.py').read_text(), '/program.py', 'exec'), scope)
imgs=np.frombuffer(Path('/images').read_bytes(),dtype=np.uint8).reshape(-1,240,320,3)
targets=np.frombuffer(Path('/commands').read_bytes(),dtype='<f8').reshape(-1,14)
schedule=json.loads(Path('/schedule').read_bytes())
def fixed():
    it=scope['policy']()
    frame=None
    step=used=0
    err=''
    masks=[]
    sent=[]
    try:
        while step<=30000:
            out=it.send(frame);frame=None
            if type(out) is int:
                if used>=len(schedule) or [out,step]!=schedule[used]:
                    err='Different camera request'
                    break
                frame=imgs[used].copy()
                if 'ea' in scope:
                    m,c,*_=scope['ea'](frame.copy())
                    bits=np.packbits(np.asarray([m,*c]), axis=0, bitorder='little')[0]
                    masks.append(hashlib.sha256(bits).hexdigest())
                used+=1
            else:
                assert out.shape == (14,) and np.isfinite(out).all()
                sent.append(out.copy())
                step+=1
    except StopIteration:
        pass
    except (ValueError,IndexError,TypeError,ArithmeticError) as exc:
        err=type(exc).__name__
    sequence=np.asarray(sent,dtype='<f8').reshape(-1,14)
    n=min(step,len(targets))
    delta=np.abs(targets[:n]-sequence[:n])
    return dict(steps=step,used=used,error=err,masks=masks,commands=hashlib.sha256(sequence.tobytes()).hexdigest(),
                max_abs=float(delta.max()) if n else None,different=int((delta>1e-9).sum()),
                runtime=[platform.python_version(),np.__version__])
json.dumps(fixed())
`;
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(base+'gerald/files.json');
  console.log('Chrome',browser.version(),plan.suite);
  const start=Date.now();
  // Keep immutable modules available to the engine's own compiled-code cache.
  // Fresh workers still load each file, initialize their own memory, and run
  // the original simulator. No instance, Python runtime or trial data is shared.
  await page.evaluate(async base=>{
    const a=await fetch(base+'pybot/python/pyodide.asm.wasm');
    const b=await fetch(base+'vendor/mj42/mujoco.bin');
    if(!a.ok||!b.ok)throw Error('Missing runtime');
    const bytes=await new Response(b.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    globalThis.runtimeCode=[
      await WebAssembly.compile(await a.arrayBuffer()),await WebAssembly.compile(bytes)
    ];
  },base);

  for(let i=+lo;i<Math.min(+hi,plan.jobs.length);i++){
    if(existsSync(join(dir,'pause')))break;
    const job=plan.jobs[i],target=join(dir,job.id+'.chrome.json');
    if(existsSync(target))continue;
    const {layout,revision,surface}=job;
    const arg={base,layout,revision,arm:surface==='stock'?'original':surface};
    const script='('+trial.toString()+')('+JSON.stringify(arg)+
      ').then(r=>postMessage({r}),e=>postMessage({error:String(e),stack:e.stack}))';
    const native=plan.detail?{
      capture:plan.suite==='different',
      meta:JSON.parse(readFileSync(join(dir,job.id+'.native.json'))),
      rgb:readFileSync(join(dir,job.id+'.images.gz')).toString('base64'),
      ctrl:readFileSync(join(dir,job.id+'.commands.gz')).toString('base64'),check}:null;
    const result=await page.evaluate(({script,native})=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
      const worker=new Worker(url,{type:'module'});
      const timeout=setTimeout(()=>{end();reject(Error('Timed out'))},160000);
      function end(){clearTimeout(timeout);worker.terminate();URL.revokeObjectURL(url)}
      worker.onerror=e=>{end();reject(Error(e.message))};
      worker.onmessage=({data})=>{
        if(data.finished){worker.postMessage(native);return}
        end();if(data.error)reject(Error(data.error+'\n'+data.stack));else resolve(data.r);
      };
    }),{script,native});
    if(job.task!==result.task||job.seed!==result.seed)throw Error('Seed mismatch at '+job.id);
    result.chrome=browser.version();
    if(plan.suite==='different'){
      for(const field of ['images','commands']){
        const path=join(dir,job.id+'.web.'+field+'.gz');
        writeFileSync(path,Buffer.from(result.capture[field],'base64'));
      }
      delete result.capture;
    }
    writeFileSync(target+'.tmp',JSON.stringify(result,null,2)+'\n');
    renameSync(target+'.tmp',target);
    console.log((i+1)+'/'+plan.jobs.length,job.id,job.published===null?'-':+job.published,+result.ok,result.steps,
      result.err,result.fixed?.max_abs||'',((Date.now()-start)/1000).toFixed(1)+'s');
  }
}finally{await browser.close()}
