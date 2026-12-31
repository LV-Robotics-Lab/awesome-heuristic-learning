// Run complete browser actions first, with freshly rendered RGB. Only then
// compare the resulting samples in Node. A second isolated actor-only test
// supplies the native RGB to check the interpreter independently of rendering.
import {createRequire} from 'node:module';
import {readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,folder,output,limit]=process.argv.slice(2);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const values=(Type,b)=>new Type(new Uint8Array(b).buffer);
const rows=readFileSync(join(folder,'reference.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const tests=rows.slice(0,+limit||rows.length);
const draw=process.env.MW_DRAW||'classic';
assert.ok(['classic','vertex'].includes(draw));
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync',
  '--disable-component-update','--no-first-run','--renderer-process-limit=1','--num-raster-threads=1']});
const reports=[];
try{
  console.log('Chrome',browser.version());
  const page=await browser.newPage();
  await page.route('**/hl15mw-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>HL-15 Meta-World checks</title>'}));
  await page.goto(new URL('hl15mw-test.html',site).href);
  await page.evaluate(async draw=>{
    const {programs,load}=await import('./lab/hl15mw/index.js');
    const {settings}=await import('./lab/hl15mw/tasks.js');
    const {Runner}=await import('./lab/runner.js');
    const {locate:findOrange}=await import('./lab/hl15mw/mask.js');
    const modules=await programs();
    const pack=bytes=>new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength).toBase64();
    window.simulate=async({task,kind,index})=>{
      const options=settings(new URLSearchParams({draw,task,actor:kind,layout:index}));
      if(options.lens!==draw)throw Error('Unexpected sensor configuration');
      const api=await load({options,modules,signal:new AbortController().signal});
      const run=new Runner(api),{world,frames}=api.inspect();
      const obs=new Float64Array(501*7),actions=new Float32Array(500*4);
      const ticks=[],calls=new Set(),marks=[];
      const files=new Map();
      let block;
      for(const line of api.raw.split('\n')){
        const file=line.match(/^# (\w+\.py)$/);
        if(file){block=[];files.set(file[1],block)}
        else block.push(line.trim());
      }
      const sample=()=>obs.set([...world.body('hand'),world.grip(),...world.obsPoint()],world.k*7);
      sample();
      let ops=0,controls=0,scores=0,reads=0,loss=null;
      const ensure=(test,msg)=>{if(!test)throw Error(task+' #'+index+': '+msg)};
      while(!run.done){
        run.step();
        if(run.done)break;
        const {stage,packet}=api.inspect(),event=run.ops.at(-1);
        const paths=event.calls?.map(o=>o.path)??[];
        ensure(paths.length>0,'untraced operation '+stage);
        for(const p of paths)calls.add(p.split(' › ').at(-1));
        if(['action','image','cap','tip','path'].includes(stage)){
          ensure(paths.some(p=>p.includes('dispatch.actions')),'Python stack missing');
          ensure(packet.yield&&packet.yield[1]>0,'yield location missing');
          const [source,lineno,text]=packet.yield;
          ensure(files.get(source)?.[lineno-1]===text,'unmatched source '+source+' line '+lineno);
          ensure(world.k===controls&&world.k===scores,'policy time');
          if(stage!=='action'){
            ensure(paths.some(p=>p.endsWith('rasterize')),'no camera for image row');
            if(task==='Basketball'){
              const f=frames.at(-1);
              ensure(f.camera===0&&f.k===world.k&&f.role==='policy','wrong basketball frame');
              ensure(packet.locate[0].every((v,k)=>v===f.centre[k]),'missing live centre');
              ensure(!!findOrange(f.rgb,f.centre),'display mask does not match policy.locate');
            }
            reads++;
          }
          if(packet.locate||packet.tip||packet.cap||packet.stereo_goal){
            const {locate,tip,cap,stereo_goal}=packet;
            marks.push({k:world.k,locate,tip,cap,stereo_goal});
          }
          actions.set(packet.command,4*world.k);
        }
        if(stage==='ctrl')ensure(world.k===controls++,'control time');
        if(stage==='physics'){
          ensure(paths.includes('tick › step › DoSimulation › mj_step'),'simulation stack');
          ensure(event.calls.find(e=>e.path.endsWith('mj_step')).n===5,'physics skip');
          ensure(world.k===controls&&world.k===scores+1,'motion time');
        }
        if(stage==='success'){
          sample();
          ensure(world.k===++scores&&scores===controls,'scoring time');
          if(world.status.ok)ticks.push(world.k);
          else if(ticks.length&&!loss)loss={k:world.k,status:world.status};
        }
        if(++ops>2200)throw Error('Rollout exceeded expected stops');
      }
      const result=api.result();
      ensure(controls===500&&scores===500&&reads>0,'incomplete rollout');
      ensure(result.any===!!ticks.length&&result.last===ticks.includes(500),'terminal verdict');
      ensure(result.first===(ticks[0]||null),'first success');
      const res={result,ticks,ops,marks,loss,terminal:world.status,actions:pack(actions),obs:pack(obs),
        images:frames.map(({rgb,...f})=>({...f,bytes:pack(rgb)})),calls:[...calls]};
      api.dispose();
      return res;
    };
    window.checkPython=({task,kind,images})=>{
      const actions=new Float32Array(2000);
      let k=0,j=0;
      const actor=modules.init(task,kind,camera=>{
        const f=images[j++];
        if(!f||f.k!==k||f.camera!==camera)throw Error('Unexpected camera request at '+k);
        return Uint8Array.fromBase64(f.bytes);
      });
      for(;k<500;k++){
        const out=actor.next();
        if(out.error)throw Error(out.error);
        actions.set(out.command,4*k);
      }
      if(j!==images.length)throw Error('Missing actor image');
      return pack(actions);
    };
  },draw);
  writeFileSync(output,'');
  for(const row of tests){
    const {task,index,kind,seed}=row;
    const id=[task,kind,index].join('-');
    const live=await page.evaluate(input=>window.simulate(input),{task,kind,index});
    const {result,ticks}=live;
    assert.equal(result.seed,seed);assert.equal(result.lens,draw);
    const read=name=>readFileSync(join(folder,name));
    const nativeActions=read(id+'.f32');
    assert.equal(hash(nativeActions),row.native.action);
    const nativeFrames=row.images.map(f=>{
      const data=read(f.sha+'.rgb');
      assert.equal(hash(data),f.sha);
      return {...f,bytes:data.toString('base64')};
    });
    const same=await page.evaluate(input=>window.checkPython(input),{
      task,kind,images:nativeFrames.filter(f=>f.reason==='policy')
    });
    const actorHash=hash(Buffer.from(same,'base64'));
    const measured=Buffer.from(live.actions,'base64');
    if(process.env.MW_EVIDENCE==='1'){
      writeFileSync(join(folder,id+'.live.f32'),measured);
      writeFileSync(join(folder,id+'.marks.json'),JSON.stringify(live.marks));
      let n=0;
      for(const f of live.images)if(f.role==='policy'){
        writeFileSync(join(folder,id+'.'+(n++)+'.live.rgb'),Buffer.from(f.bytes,'base64'));
      }
    }
    const a=values(Float32Array,measured),b=values(Float32Array,nativeActions);
    const maximum=(x,y)=>x.reduce((s,v,i)=>Math.max(s,Math.abs(v-y[i])),0);
    const target=values(Float64Array,read(id+'.f64')),x=values(Float64Array,Buffer.from(live.obs,'base64'));
    let hand=0,grip=0,obj=0,actionSteps=0,tickDiff=0;
    for(let k=0;k<=500;k++){
      const d=j=>Math.abs(x[k*7+j]-target[k*18+j]);
      hand=Math.max(hand,d(0),d(1),d(2));grip=Math.max(grip,d(3));obj=Math.max(obj,d(4),d(5),d(6));
      if(k<500&&maximum(a.subarray(k*4,k*4+4),b.subarray(k*4,k*4+4))>0)actionSteps++;
      if(k>0&&ticks.includes(k)!==row.ticks.includes(k))tickDiff++;
    }
    const rgb=live.images.map(f=>{
      const native=nativeFrames.find(n=>n.k===f.k&&n.camera===f.camera&&n.reason===(f.role==='before'?'release':f.role));
      const meta=[f.k,f.camera,f.role];
      if(!native)return [...meta,null];
      const x=Buffer.from(f.bytes,'base64'),y=Buffer.from(native.bytes,'base64');
      assert.equal(x.length,384*384*3);
      let e=0;
      for(let i=0;i<x.length;i++)e+=Math.abs(x[i]-y[i]);
      return [...meta,e/x.length];
    });
    const report={...result,loss:live.loss,terminal:live.terminal,native:row.native,nativeRelease:row.release,publishedMatch:row.exact,actorHash,
      exactActor:actorHash===row.native.action,actorMax:maximum(values(Float32Array,Buffer.from(same,'base64')),b),
      liveHash:hash(measured),maxAction:maximum(a,b),actionSteps,tickDiff,hand,grip,obj,rgb,nativeReads:row.images.length,ops:live.ops};
    reports.push(report);
    appendFileSync(output,JSON.stringify(report)+'\n');
    console.log(reports.length,id,report.exactActor?'actor exact':report.actorMax,result.first,row.native.first,result.last,
      'Δ steps',tickDiff,'Δ actions',actionSteps,'error',result.error);
  }
  const n=test=>reports.filter(test).length;
  console.log('Actor same action bytes',n(r=>r.exactActor),'/',reports.length);
  for(const k of ['any','last','first'])console.log(k,n(r=>r[k]===r.native[k]),'/',reports.length);
  console.log('Step verdict differences',reports.reduce((z,r)=>z+r.tickDiff,0));
  assert.ok(reports.every(r=>!r.error&&r.publishedMatch),'Native reference or browser policy error');
}finally{await browser.close()}
