// Exercise the live, instrumented worker. The browser never receives a score,
// action or pose stream from either native Python or the author's records.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4198/';
const dir=process.argv[2];
assert.ok(dir,'Pass a new private capture folder.');
const splits=process.argv.slice(3);
const bounds={dev:[0,223],test:[30000,30511],stress:[40000,40127]};
const commands=(splits.length?splits:['dev:3','test','stress']).map(query=>{
  const [split,span]=query.split(':');
  const [first,last]=bounds[split];
  const [lo,hi=lo]=span?span.split('-').map(Number):[first,last];
  assert.ok(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=first&&hi<=last&&lo<=hi);
  return {split,lo,hi};
});
const compare=process.env.COMPARE;
if(!compare)await mkdir(resolve(dir));
else assert.equal(resolve(compare),resolve(dir),'Comparison folder must match the capture folder');
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const page=await browser.newPage({serviceWorkers:'block'});

async function run({base,split,lo,hi}){
  function check(ok,msg){if(!ok)throw Error(msg)}
  const lib=base+'lab/';
  const [{default:init},{load},{Runner},bundle]=await Promise.all([
    import(lib+'vendor/mj42/init.js'),import(lib+'pods499/index.js'),import(lib+'runner.js'),
    fetch(lib+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(bundle.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  const app=await load({mj,options:{split,seed:lo}});
  const runner=new Runner(app);
  const [first,rest]=app.raw.split('\n# experiment.py\n');
  const policy=first.split('# policy499.py\n')[1].split('\n');
  const harness=rest.split('\n');
  const code=new Map();
  for(const [n,list] of [[1,policy],[-1,harness]]){
    for(const [index,line] of list.entries())code.set(n*(index+1),line.trim());
  }
  const found=new Set();
  try{
    for(let seed=lo;seed<=hi;seed++){
      runner.reset(seed);
      check(!app.result()&&app.data.time===0,'Premature result at boot');
      const buffer=new Float64Array(4000*9);
      const calls={},trace={},counts={};
      const start=performance.now();
      let n=0,moves=0,commands=0,poses=0,reads=0;
      const q=app.data.qpos.slice();
      const goal=new Float64Array(6);
      let observed=false;
      while(!runner.done){
        const before=app.data.time;
        if(!runner.next())continue;
        const {op,line,visited}=app.trace;
        const record=runner.ops.at(-1);
        if(op!=='result')check(!app.result(),'Premature result');
        if(++n>60000)throw Error('Loop exceeded operation budget');
        const elapsed=app.data.time-before;
        check(Math.abs(elapsed-(op==='move'?.01:0))<1e-10,'Clock outside mj_step');
        if(op==='move')q.set(app.data.qpos);
        else for(let k=0;k<q.length;k++)if(q[k]!==app.data.qpos[k])throw Error('Pose outside physics');
        if(!visited.includes(line)||!line||code.get(line)!==app.lines[record.line])
          throw Error('Mismatched source line '+JSON.stringify({op,line,visited,statement:app.lines[record.line]}));
        found.add(record.line);
        counts[op]=(counts[op]||0)+1;
        {
          const all=record.calls||[];
          for(const {path,n} of all){
            if(seed===lo)calls[path]=(calls[path]||0)+n;
            if(path.endsWith('play › z'))reads+=n;
          }
          if(op==='move')check(all.some(x=>x.path.endsWith('trial › mj_step')),'Missing physics call');
          if(op==='contacts')check(all.some(x=>x.path.endsWith('trial › mj_forward')),'Missing forward call');
          if(op==='command')check(all.some(x=>x.path.endsWith('drive › play')),'Missing controller resume');
          if(op==='probe'||op==='decision')check(all.some(x=>x.path.endsWith('play › z')),'Missing lift read');
          if(!trace[op])trace[op]={line,visited,paths:all.map(x=>x.path)};
        }
        if(op==='look')observed=true;
        if(op==='command'){
          const state=app.detail().dock;
          check(observed&&state.line===14&&state.target.length===6,'Invalid output');
          check(commands===moves&&commands<4000,'Invalid command schedule');
          goal.set(state.target);commands++;
        }
        if(op==='apply'){
          for(let k=0;k<goal.length;k++)check(goal[k]===app.data.ctrl[k],'Command mismatch');
        }
        if(op==='move')moves++;
        if(op==='contacts'){
          const state=app.detail().dock;
          check(state.moves===moves&&commands===moves&&moves===poses+1,'Sample mismatch');
          const offset=poses*9;
          buffer.set(goal,offset);
          buffer[offset+6]=app.data.qpos[2];buffer[offset+7]=state.ear;buffer[offset+8]=state.j;
          poses++;
        }
      }
      const result=app.result(),s=app.detail().dock;
      check(found.size===app.lines.length,'Unvisited instruction');
      check(result?.seed===seed&&result.steps===commands*10&&commands===poses,'Bad sample count');
      check(s.reads===reads&&counts.look===1&&counts.score===2&&counts.result===1,'Bad read or score count');
      check(result.timeout===(poses===4000),'Bad time limit');
      check(result.ok===(!result.timeout&&result.earbuds.every(b=>b.ok)),'Verdict mismatch');
      const packet={result,eye:s.eye,reads,counts,ms:Math.round(performance.now()-start),
        table:[s.height,s.duration],actions:new Uint8Array(buffer.buffer,0,poses*9*8).toBase64()};
      if(seed===lo)packet.trace={calls,trace};
      postMessage(packet);
    }
  }finally{app.dispose()}
}

try{
  if(process.env.DOCK_ROOT){
    assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));
    const files=['scene.py','experiment.py','policy.py','characters/policy499.py','characters/score.py','characters/locked.json'];
    for(const name of files)await page.route(base+'media/sources/pods499/'+name,async r=>
      r.fulfill({body:await readFile(resolve(process.env.DOCK_ROOT,'docklab',name))}));
  }
  if(process.env.NETWORK)await page.route(base+'media/sources/**',r=>r.fulfill({status:404,body:''}));
  await page.goto(base+'lab/pods499/index.js');
  await page.exposeFunction('save',async({actions,...data})=>{
    const bytes=Buffer.from(actions,'base64');
    const {seed,steps,ok}=data.result;
    assert.equal(bytes.length,steps/10*9*8);
    data.chrome=browser.version();
    data.sha256=createHash('sha256').update(bytes).digest('hex');
    if(compare){
      const original=JSON.parse(await readFile(resolve(dir,seed+'.json'),'utf8'));
      assert.deepEqual(data.result,original.result);
      assert.deepEqual(data.eye,original.eye);
      assert.deepEqual(data.counts,original.counts);
      assert.equal(data.sha256,original.sha256);
      assert.equal(data.reads,original.reads);
      assert.equal(data.chrome,original.chrome);
    }else{
      await writeFile(resolve(dir,seed+'.bin'),bytes,{flag:'wx'});
      await writeFile(resolve(dir,seed+'.json'),JSON.stringify(data),{flag:'wx'});
    }
    console.log(seed,steps/10,ok,data.reads,data.ms);
  });
  for(const params of commands){
    await page.evaluate(async ({script,options})=>{
      const code='('+script+')('+JSON.stringify(options)+').then(()=>postMessage({done:true}),e=>postMessage({error:String(e),stack:e.stack}))';
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      const job=new Worker(url,{type:'module'});
      try{
        await new Promise((resolve,reject)=>{
          let pending=Promise.resolve();
          job.onerror=e=>reject(Error(e.message));
          job.onmessage=({data})=>{
            if(data.error)return reject(Error(data.error+'\n'+data.stack));
            if(data.done)return pending.then(resolve,reject);
            pending=pending.then(()=>globalThis.save(data)).catch(reject);
          };
        });
      }finally{job.terminate();URL.revokeObjectURL(url)}
    },{script:run.toString(),options:{base,...params}});
  }
}finally{await browser.close()}
