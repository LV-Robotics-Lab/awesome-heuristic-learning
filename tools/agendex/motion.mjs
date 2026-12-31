// All actions originate inside a dedicated browser worker. Host-side comparison
// reads the independent native records only after these files have been written.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4304/');
const out=process.argv[3]||'agendex-results';
await mkdir(out,{recursive:true});

async function run(kind,lab){
  const {load}=await import(lab+'agendex/index.js');
  const {Runner}=await import(lab+'runner.js');
  const task=await load({options:{graspScene:kind}}),runner=new Runner(task);
  const trials=[];
  async function digest(v){
    const bytes=await crypto.subtle.digest('SHA-256',v);
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function observation(){
    const cloud=task.cloud();
    if(cloud.length!==8192*3||!cloud.every(Number.isFinite))throw Error('Invalid sample');
    const v=[0,0,0];
    for(let j=0;j<cloud.length;j++)v[j%3]+=cloud[j]/8192;
    return {cloud_mean:v,cloud_sha256:await digest(cloud)};
  }
  function planned(op){
    return op.calls.flatMap(call=>Array(call.n).fill(call.path.replace(/^tick › /,'')));
  }
  const byFile=task.raw.split('# cloud_grasp/policy.py\n');
  const top=byFile[0].split('\n'),inner=['',...byFile[1].split('\n')];
  function source(control){
    if(!control.lines.length)throw Error('Missing source map');
    for(const line of control.lines){
      const row=line<0?inner[-line]:top[line];
      if(!row?.trim())throw Error('Bad source line '+line);
    }
  }
  for(const index of [20000,20001]){
    runner.reset(index);
    const frames=[],wait=[],scans=[];
    const deck=task.visual.decks[index],m=task.model,d=task.data;
    if(deck.environment.length!==32768*3||deck.seed!==202612200+index||
       task.visual.shapes.length!==41||!deck.shape.f.length)throw Error('Scene inputs');
    const k=task.visual.target;
    const Z=d.xpos[3*k+2];
    const observe=()=>({sec:d.time,pos:[...d.xpos.slice(3*k,3*k+3)],rot:[...d.xmat.slice(9*k,9*k+9)]});
    let finished=false,seq=0,ops=0,checkpoint=[],previousCloud=null,lastTravel=0;
    let steps=0,forwards=0;
    while(!runner.done){
      const before=observe();
      let previous=before.sec;
      while(runner.next()){
        const {line}=runner.event,info=task.detail().grasp,state=runner.state();
        const op=state.trace.ops.at(-1);
        ops++;
        const [[,lift],[label]]=state.readout;
        if((label==='Pass'||label==='Miss')!==(line===11||line===12))throw Error('Early result');
        const z=d.qpos[m.jnt_qposadr[m.body_jntadr[k]]+2];
        if(lift!==((z-Z)*1000).toFixed(1)+' mm')throw Error('Stale lift');
        if(line===0||line===3){
          if(info.control||info.cloudPose===previousCloud)throw Error('Stale policy');
          previousCloud=info.cloudPose;
          if(Math.max(...previousCloud.pos.map((v,i)=>Math.abs(v-before.pos[i])))>1e-12)
            throw Error('Stale pose');
        }
        if(info.cloudPose!==previousCloud)throw Error('Cloud changed without sampling');
        if(line===1){
          source(info.control);
          scans.push({...task.scan,...await observation(),calls:planned(op)});
        }
        if(line===5){
          source(info.control);
          if(task.checkpoint())checkpoint.push([info.t,info.control.stop]);
        }
        if(line===2||line===10){
          const physics=op.calls.filter(c=>c.path.endsWith(' › mj_step'));
          if(physics.length!==1||physics[0].n!==4||
            !op.calls.at(-1).path.endsWith(' › mj_forward'))throw Error('Incorrect physics calls');
          steps+=4;forwards++;
          if(Math.abs(d.time-previous-1/120)>1e-9)throw Error('Wrong physics clock');
          previous=d.time;
          if(kind==='belt'&&!(info.travel>lastTravel))throw Error('Belt stopped');
          if(kind==='bowl'&&info.travel!==0)throw Error('Unexpected motion');
          lastTravel=info.travel;
        }else if(previous!==d.time)throw Error('Unrequested motion');
        if(line===11||line===12)finished=true;
      }
      const s=runner.state(),list=s.trace.ops,order=list.map(o=>o.line).join(',');
      if(!s.trace.complete||s.trace.seq!==++seq||s.done!==finished)throw Error('Trace lifecycle');
      if(list.at(-1).line===2){
        const expected=wait.length%4===0?'0,1,2':'2';
        if(order!==expected)throw Error('Waiting order '+order);
        wait.push(before);
      }else{
        const t=frames.length;
        if(order!==(t===0?'0,1,':'')+'3,4,5,6,7,8,9,'+(t===480?'11':'10'))
          throw Error('Command order '+order);
        const calls=planned(list.find(o=>o.line===5));
        const track=calls.some(c=>c.endsWith('Dynamic._track'));
        if(track!==(t>=(kind==='belt'?30:12)))throw Error('Tracking branch at '+t);
        const held=list.find(o=>o.line===7).calls.some(c=>c.path.endsWith('mj_contactForce'));
        if(task.frame.touch&&!held)throw Error('Missing force');
        frames.push({...task.frame,...await observation(),calls});
      }
    }
    const result=task.result();
    if(frames.length!==481||wait.length!==result.waited||scans.length!==1+wait.length/4)
      throw Error('Incorrect observation count');
    trials.push({kind,index,seed:deck.seed,layout:deck.layout,frames,scans,wait,result,
      environment_sha256:await digest(deck.environment),
      evidence:{ops,checkpoint,substeps:steps,forwards,travel:lastTravel}});
  }
  runner.reset(20000);
  if(task.data.time!==0||task.detail().grasp.best||task.detail().grasp.control||task.cloud()||
     task.readout()[1][0]!=='Best')throw Error('Reset failed');
  task.dispose();
  return trials;
}

const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' HTTP '+r.status())});
  await page.goto(new URL('lab/agendex/inputs/manifest.json',base).href);
  for(const kind of ['belt','bowl']){
    const script='('+run.toString()+')('+JSON.stringify(kind)+','+JSON.stringify(new URL('lab/',base).href)+
      ').then(trials=>postMessage({trials})).catch(error=>postMessage({error:String(error.stack||error)}))';
    const receipt=await page.evaluate(script=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
      const worker=new Worker(url,{type:'module'});
      const timer=setTimeout(()=>finish({error:'Browser run timed out'}),120000);
      function finish(value){
        clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);
        if(value.error)reject(Error(value.error));else resolve(value);
      }
      worker.onmessage=e=>finish(e.data);worker.onerror=e=>finish({error:e.message});
    }),script);
    for(const r of receipt.trials){
      const {index,frames,result,evidence}=r;
      assert.equal(result.warnings,0);
      assert.equal(result.timeout,false);
      assert.equal(result.success,result.best>=121);
      assert.equal(result.best,Math.max(...frames.map(f=>f.count)));
      assert.deepEqual(evidence.checkpoint,kind==='belt'?[[30,'velocity']]:[[145,'register']]);
      await writeFile(join(out,'chrome-'+kind+'-'+index+'.json'),JSON.stringify({...r,chrome:browser.version()}));
      console.log('Chrome',browser.version(),kind,index,'wait',result.waited,'best',result.best,
        'lift',frames.at(-1).lift_m,'operations',evidence.ops);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
