// Start the same Pyodide controller and 4.2.0 world as the visible player.
// Native tapes never enter the browser. Node compares after each completed run.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4216/';
const tapes=process.env.TAPES;
const count=Number(process.argv[2]||80);
const policy=process.env.POLICY||'gerald';
assert.ok(['gerald','shuai'].includes(policy)&&Number.isInteger(count)&&count>0&&count<=80);
if(policy==='gerald')assert.ok(tapes,'Set TAPES to native.py --tapes output');
const selected=process.env.LAYOUTS?.split(',').map(Number)||Array.from({length:count},(_,i)=>i+1);
assert.equal(selected.length,new Set(selected).size);
assert.ok(selected.every(x=>Number.isInteger(x)&&x>=1&&x<=80));
const nativeSteps=new Map();
if(policy==='gerald'){
  const filename=process.env.NATIVE||resolve(tapes,'../native.jsonl');
  const lines=(await readFile(filename,'utf8')).trim().split('\n');
  for(const line of lines){
    const {task,group,index,steps}=JSON.parse(line);
    nativeSteps.set([task,group,index+1].join('/'),steps);
  }
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1']});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
if(process.env.ACT_ROOT){
  await page.route('**/media/sources/kori/*.xml',async route=>{
    const file=new URL(route.request().url()).pathname.split('/').pop();
    assert.ok(['pen.xml','cube.xml','airpods.xml','jepa.xml'].includes(file));
    await route.fulfill({contentType:'application/xml',body:await readFile(resolve(process.env.ACT_ROOT,'sim',file))});
  });
}
try{
  await page.goto(new URL('experiments/',base).href);
  await page.evaluate(async policy=>{
    const lab=new URL('../lab/',location.href).href;
    const [{default:init},binary,sim,controller,calls]=await Promise.all([
      import(lab+'vendor/mj42/init.js'),fetch(lab+'vendor/mj42/mujoco.bin'),
      import(lab+'kori/world.js'),import(lab+'kori/controller.js'),import(lab+'calls.js')
    ]);
    const wasmBinary=await new Response(binary.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const signal=new AbortController().signal;
    const mj=await init({wasmBinary}),code=await controller.controller(signal,policy);
    if(mj.mj_versionString()!=='4.2.0'||code.gerald!==(policy==='gerald'))throw Error('Unexpected runtime');
    const source=code.raw.split('\n');
    let model,assets,previous;
    window.run=async options=>{
      const {task,layout}=options;
      if(previous!==task){
        model?.delete();
        assets=await sim.assets(options,signal);
        model=sim.compile(mj,assets);
        previous=task;
      }
      const scene=sim.world(mj,model,assets,options);
      const driver=controller.bind(mj,scene,code,task);
      const tape=new Float64Array(scene.horizon*16);
      const log=new calls.CallLog(),paths=new Set(),stops=new Set();
      driver.reset();
      function* command(){
        while(!scene.state.done){
          const input=calls.invoke('read poses',driver.read);
          if(!input.every(Number.isFinite))throw Error('Invalid observation');
          const [action,visited,at]=calls.invoke('next',driver.command);
          if(visited.some(n=>!source[n-1])||(policy==='gerald'&&!source[at-1]?.includes('yield')))
            throw Error('Invalid source location '+[task,scene.state.tick,at]);
          stops.add(at);
          tape.set(action,16*scene.state.tick);
          yield;
          for(const _ of scene.advance(action)){}
        }
      }
      try{
        const iter=command();
        while(!log.next(iter).done){
          if(layout===1)for(const call of log.calls||[])paths.add(call.path);
        }
        const bytes=new Uint8Array(tape.buffer);
        let binary='';
        for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        return {...options,...scene.state.result,tape:btoa(binary),stops:Array.from(stops),
          ...(layout===1?{paths:Array.from(paths)}:{})};
      }finally{driver.dispose();scene.dispose()}
    };
    window.cleanup=()=>{code.destroy();model?.delete()};
  },policy);
  for(const task of ['jepa','cube','pen','airpods']){
    for(const layout of selected){
      for(const condition of ['clean','mild','strong']){
        const {tape,...row}=await page.evaluate(opts=>window.run(opts),{task,condition,layout});
        const browserBytes=Buffer.from(tape,'base64');
        row.hash=createHash('sha256').update(browserBytes).digest('hex');
        if(policy==='gerald'){
          const raw=gunzipSync(await readFile(resolve(tapes,task+'-'+condition+'-'+layout+'.gz')));
          assert.equal(raw.length,browserBytes.length);
          row.native_hash=createHash('sha256').update(raw).digest('hex');
          let maxJoint=0,maxGrip=0,first=null;
          const n=nativeSteps.get([task,condition,layout].join('/'));
          assert.ok(n>0&&n*128<=raw.length);
          const end=Math.min(n,row.steps)*128;
          for(let i=0;i<end;i+=8){
            const diff=Math.abs(raw.readDoubleLE(i)-browserBytes.readDoubleLE(i));
            if(i%64<48)maxJoint=Math.max(maxJoint,diff);
            else maxGrip=Math.max(maxGrip,diff);
            if(first===null&&diff>1e-6)first=Math.floor(i/128)+1;
          }
          Object.assign(row,{maxJoint,maxGrip,first});
        }
        console.log(JSON.stringify(row));
        assert.deepEqual(errors,[]);
      }
    }
  }
  await page.evaluate(()=>window.cleanup());
}finally{await browser.close()}
