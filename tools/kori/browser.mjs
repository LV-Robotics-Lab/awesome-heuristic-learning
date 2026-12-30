// Independently simulate each specified start. No reference record or target
// verdict is fetched by the browser. Use --output via a shell redirect.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4216/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('response',r=>{if(r.status()>=400&&!r.url().includes('media/sources'))console.error(r.status(),r.url())});
if(process.env.ACT_ROOT){
  await page.route('**/media/sources/kori/*.xml',async route=>{
    const task=route.request().url().split('/').pop();
    await route.fulfill({contentType:'application/xml',body:await readFile(resolve(process.env.ACT_ROOT,'sim',task))});
  });
}
try{
  await page.goto(new URL('experiments/',base).href);
  await page.evaluate(async()=>{
    const root=new URL('../lab/',location.href).href;
    const [{default:init},r,sim,controller,calls]=await Promise.all([
      import(root+'vendor/mj42/init.js'),fetch(root+'vendor/mj42/mujoco.bin'),import(root+'kori/world.js'),
      import(root+'kori/controller.js'),import(root+'calls.js')]);
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const signal=new AbortController().signal;
    const mj=await init({wasmBinary});
    const code=await controller.controller(signal);
    console.log('MuJoCo',mj.mj_versionString());
    let previous,key,model,assets;
    window.fixture=async(task,condition,layout)=>{
      const options={task,condition,layout};
      const batch=task+sim.external(condition);
      if(batch!==key){
        model?.delete();
        assets=await sim.assets(options,signal);
        model=sim.compile(mj,assets);
        key=batch;
      }
      const scene=sim.world(mj,model,assets,options);
      const clean=condition==='replay'?sim.world(mj,model,assets,{...options,condition:'control'}):null;
      const driver=controller.bind(mj,clean||scene,code,task);
      driver.reset();
      let count=0;
      const tape=new Float64Array(scene.horizon*16);
      const lines={},log=new calls.CallLog(),paths=new Set();
      function* run(){
        while(!scene.state.done){
          driver.read();
          const [action,visit]=calls.invoke('next',driver.command);
          for(const n of visit)lines[n]=(lines[n]||0)+1;
          tape.set(action,count*16);
          count++;
          yield 1;
          if(clean)for(const _ of clean.advance(action)){}
          for(const _ of scene.advance(action)){}
        }
      }
      try{
        const proc=run();
        while(!log.next(proc).done)for(const c of log.calls||[])paths.add(c.path);
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',tape)),b=>b.toString(16).padStart(2,'0')).join('');
        return {...options,...scene.state.result,clean:clean?.state.result.ok,
          hash,lines,paths:Array.from(paths),...(layout===1?{first:Array.from(tape.slice(0,16))}:{})};
      }finally{driver.dispose();clean?.dispose();scene.dispose()}
    };
  });
  const commands=process.argv.slice(2);
  for(const spec of commands.length?commands:['jepa:push:1','jepa:replay:1','cube:control:1','pen:control:1','airpods:control:1']){
    const [task,cond,span]=spec.split(':');
    const [lo,hi=lo]=span.split('-').map(Number);
    for(let i=lo;i<=hi;i++)for(const condition of cond.split(',')){
      const res=await page.evaluate(async a=>window.fixture(...a),[task,condition,i]);
      console.log(JSON.stringify(res));
    }
  }
  if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close()}
