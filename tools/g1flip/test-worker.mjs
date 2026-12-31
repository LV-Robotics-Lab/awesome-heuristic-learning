// Loaded only by the local test server. Transfer exactly one packed motion at
// a time to the Node process. The dedicated pair check computes an independent
// motion inside Chrome. No Node frames or published verdicts enter the worker.
const mode=new URL(location.href).searchParams.get('mode');
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  b=>b.toString(16).padStart(2,'0')).join('');
const backend=async()=>{
  const {default:init}=await import('./lab/vendor/mj42/init.js');
  const pack=await fetch('./lab/vendor/mj42/mujoco.bin');
  if(!pack.ok)throw Error('Missing shared MuJoCo 4.2.0');
  const wasmBinary=await new Response(pack.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  return {mj,wasmSHA256:await digest(wasmBinary)};
};

async function sourceRuntime(){
  // Optional diagnostic. Run the TS checkout directly with only types erased.
  const {simulate}=await import('./source/src/sim/physics.ts');
  const {GROUNDS}=await import('./source/src/sim/ground.ts');
  const xml=await (await fetch('./source/src/sim/g1.xml')).text();
  return (mj,{turns,ground,extended})=>({
    motion:simulate(mj,xml,GROUNDS[ground],{turns,compensate:true,duration:extended?9500:undefined})
  });
}

async function galleryRuntime(){
  const {load}=await import('./lab/g1flip/index.js');
  const {Runner}=await import('./lab/runner.js');
  return async(mj,options,check)=>{
    const task=await load({mj,zh:false,options,signal:new AbortController().signal});
    try{
      const runner=new Runner(task);
      const trace={events:0,cycles:0,calls:0,dynamics:0,predictions:0,observations:0,records:0,lines:[]};
      const seen=new Set();
      if(check)check.sample(task,'start');
      while(!runner.done){
        runner.step();
        if(runner.done)break;
        if(++trace.events>2_000_000)throw Error('Trace did not terminate');
        const op=runner.ops.at(-1);
        if(!op||op.line!==runner.event.line||op.value!==runner.values[op.line]||!op.owner||!task.lines[op.line])
          throw Error('Unsynchronized runner operation');
        seen.add(op.line);
        let event;
        for(const {path,n} of op.calls||[]){
          trace.calls+=n;
          const name=path.split(' › ').at(-1);
          if(name==='mj_step'){trace.dynamics+=n;event='step'}
          if(name==='mj_step(trial)')trace.predictions+=n;
          if(name==='mj_subtreeVel'){trace.observations+=n;event='sense'}
          if(name==='record'){trace.records+=n;event='frame'}
        }
        if(check&&event)check.sample(task,event);
      }
      trace.cycles=runner.count;
      trace.lines=Array.from(seen).sort((a,b)=>a-b);
      const result=task.motion();
      if(!trace.events||!trace.calls||!trace.lines.length)throw Error('Missing live call trace');
      if(check)trace.same=check.finish(task,result);
      return {motion:result,trace};
    }finally{task.close()}
  };
}

// Same-browser cross-check. Read the visible body poses and telemetry exactly
// where the instrumented controller records or advances a sample. The live
// controller receives only the G1 task options and its own MuJoCo instance.
function pair(original){
  const {frames,duration}=original;
  const stats={displayStarts:0,displaySenses:0,displayFrames:0,displaySteps:0,differentPoseSamples:0,differentComSamples:0,
    differentKneeSamples:0,differentContacts:0,differentClearances:0,delayedAngles:0,
    delayedClearances:0,differentValues:0,maxDelayDeg:0,maxDelayClearanceMm:0};
  let advanced=null;
  function sample(task,event){
    const state=task.detail().g1flip,step=event==='step';
    const at=step?++stats.displaySteps:event==='frame'?stats.displayFrames++:
      event==='sense'?stats.displaySenses++:stats.displayStarts++;
    if(task.readout()[1][1]!==state.angle.toFixed(1)+'°'||task.time()!==(at*.001).toFixed(3)+' s')
      throw Error('Text does not describe the same sample '+at);
    if(state.ms!==at||state.kind!==event||at>duration)throw Error('Display time or operation mismatch '+at);
    const offset=at*279;
    if(state.pose.length!==210||!state.pose.every((v,i)=>v===frames[offset+69+i]))stats.differentPoseSamples++;
    if(state.com.length!==3||!state.com.every((v,i)=>v===frames[offset+i]))stats.differentComSamples++;
    if(state.contacts!==frames[offset+6])stats.differentContacts++;
    if(Math.fround(state.clearance)!==frames[offset+9])stats.differentClearances++;
    if((step||event==='frame')&&state.knee!==frames[offset+14-(step?279:0)])stats.differentKneeSamples++;
    if(step||event==='start')advanced=state;
    else if(advanced){
      if(advanced.angle!==state.angle)stats.delayedAngles++;
      if(advanced.clearance!==state.clearance)stats.delayedClearances++;
      stats.maxDelayDeg=Math.max(stats.maxDelayDeg,Math.abs(advanced.angle-state.angle));
      stats.maxDelayClearanceMm=Math.max(stats.maxDelayClearanceMm,1000*Math.abs(advanced.clearance-state.clearance));
      advanced=null;
    }
  }
  function finish(task,motion){
    if(stats.displayFrames!==duration+1||stats.displaySteps!==duration||stats.displaySenses!==duration+1||stats.displayStarts!==1)
      throw Error('Missing live frames');
    const {frames:a,...ma}=original,{frames:b,...mb}=motion;
    const u=new Uint32Array(a.buffer,a.byteOffset,a.length),v=new Uint32Array(b.buffer,b.byteOffset,b.length);
    if(u.length!==v.length)throw Error('Motion sizes differ');
    for(let j=0;j<u.length;j++)if(u[j]!==v[j])stats.differentValues++;
    stats.identicalMetadata=JSON.stringify(ma)===JSON.stringify(mb);
    stats.runtimePass=task.detail().g1flip.score?.passed;
    return stats;
  }
  return {sample,finish};
}

let ready;
async function start(){
  const {mj,wasmSHA256}=await backend();
  const run=mode==='probe'?await sourceRuntime():await galleryRuntime();
  const direct=mode==='pair'?await sourceRuntime():null;
  return {mj,wasmSHA256,run,direct};
}
self.onmessage=async({data:{options,token}})=>{
  try{
    const {mj,wasmSHA256,run,direct}=await (ready??=start());
    const check=direct?pair(direct(mj,options).motion):null;
    const {motion,trace}=await run(mj,options,check);
    const {frames,...metadata}=motion;
    if(!(frames instanceof Float32Array))throw Error('Expected Float32 frames from motion()');
    const reply=await fetch('./capture/'+token,{method:'POST',body:frames});
    if(!reply.ok)throw Error('In-memory transfer failed '+reply.status);
    self.postMessage({metadata,trace,wasmSHA256});
  }catch(e){self.postMessage({error:e.stack||e.message||String(e)})}
};
