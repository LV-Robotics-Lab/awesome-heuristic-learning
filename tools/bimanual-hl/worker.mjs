import {init} from '/lab/bimanual-hl/engine.js';
import {receive} from '/lab/bimanual-hl/assets.js';
import {protocol} from '/lab/bimanual-hl/lines.js';

let driver,trial,reset,current;
const vectors=['qpos','qvel','ctrl','xpos','site_xpos'];
function sample(world){
  if(reset.length>=20)return;
  const state=Object.fromEntries(vectors.map(k=>[k,Array.from(world.view(k,'d'))]));
  const [time,ncon]=world.view('metrics','d');
  reset.push({...state,time,ncon});
}
self.onmessage=async ({data})=>{
  try{
    if(!driver){
      trial=!!data.trial;
      const signal=new AbortController().signal;
      const remote=trial?await receive(signal,undefined,data.ledger):null;
      if(data.ledger)await remote.add(data.files);
      if(remote?.missing().length)throw Error('Missing '+remote.missing().map(([name])=>name).join(', '));
      driver=await init(signal,{trial,data:remote?.data,scalar:data.scalar,ledger:data.ledger,rect:data.rect,turbo:data.turbo},world=>{current=world;if(data.reset)sample(world)});
      postMessage({info:driver.info});
      return;
    }
    reset=[];
    const {config,trace,firstOnly}=data;
    const iterator=await driver.run(config,trace);
    const program=protocol(config.version,trial);
    const evidence={events:0,keys:{},calls:{},reads:{},steps:0,images:0,actions:0,arms:0};
    let result,first,last,surface,pose,prev,local,act,rows=[],visual=null;
    try{
      for(;;){
        const {value:e,done}=iterator.next();
        if(done)throw Error('No final result');
        if(!trace){result=e.report;break}
        if(!e.owner||!e.pos||!program[e.key]||program[e.key].pos!==e.pos)throw Error('Missing line '+e.key);
        if(e.packet){
          const x=local=e.packet;
          if(!trial){
            if(!x.pose?.length||x.pose.length%12)throw Error('Missing geometry');
            if(!x.state||x.state.steps<evidence.steps)throw Error('Time reversed');
            if(Math.abs(x.state.steps*.002-x.state.t)>1e-7)throw Error('Wrong simulation clock');
            if(x.kind==='reset'){
              if(x.state.steps!==20||x.surface?.items.length*12!==x.pose.length)throw Error('Wrong initial state');
              if(!x.calibration.removed.includes('T_world_plate')||x.calibration.removed.length!==5||!x.spec)
                throw Error('Incomplete object prior removal');
              surface=x.surface.items;
              evidence.geoms=surface.length;
              evidence.sync=0;
            }
            if(x.kind==='motion'){
              if(x.state.steps<=evidence.steps)throw Error('Missing physics');
              const [t,n]=current.view('metrics','d'),ctrl=current.view('ctrl','d'),geo=current.view('geom_xpos','d');
              if(t!==x.state.t||n!==x.state.ncon||ctrl.length!==x.state.ctrl.length||ctrl.some((v,i)=>v!==x.state.ctrl[i]))
                throw Error('Control, contacts or time lagged physics');
              for(const item of surface)if(item.body>0)for(let d=0;d<3;d++){
                if(Math.fround(geo[item.object*3+d])!==x.pose[item.id*12+d])
                  throw Error('Mesh '+item.name+' lagged physics at '+t+' s');
              }
              evidence.sync++;
              if(!x.trace.some(c=>c.name==='mj_step'&&c.file==='mujoco.py'))throw Error('Missing mj_step trace');
              if(!x.trace.some(c=>c.name==='command'&&c.n===2))throw Error('Missing arm commands');
              if(pose&&pose.some((v,k)=>v!==x.pose[k]))evidence.arms++;
              if(data.single&&!prev&&!evidence.single){driver.check();prev=x.state.steps}
              else if(prev&&!evidence.single){evidence.single=x.state.steps-prev;prev=0}
            }
            evidence.steps=x.state.steps;
            pose=x.pose;
          }
          if(x.images?.length){
            first??=x.images[0];evidence.images+=x.images.length;
            if(firstOnly){result={first:true};break}
          }
          if(x.feedback?.privileged_geometry)throw Error('Privileged geometry leaked');
          for(const c of x.trace||[])for(const [k,r] of Object.entries(c.reads||{})){
            if(!r.lines.every(line=>c.lines.includes(line)))throw Error('Read outside executed source');
            const item=evidence.reads[k]??={n:0,value:r.value};
            if(JSON.stringify(item.value)!==JSON.stringify(r.value))throw Error('Read inconsistent parameter');
            item.n+=r.n;
          }
          if(x.kind==='policy'||x.kind==='record'){
            act=x.action;
            evidence.actions++;
            if(!x.trace.some(c=>c.name==='act'&&c.stack.at(-1)==='act'))throw Error('Missing policy trace');
            if(!trial&&!firstOnly)(evidence.commands??=[]).push({i:x.feedback.step_index,at:x.state.steps,
              kind:x.action.kind,phase:x.phase,obs:x.input_sha,act:x.action_sha});
            if(trial)rows.push({n:x.n,kind:x.action.kind,actual:x.report.actualHash,expected:x.report.expectedHash,
              exact:x.report.exact,count:x.report.cids.length,chain:x.report.chain,tolerant:x.report.tolerant,
              fields:x.report.changes.map(d=>d.key),deltas:x.report.changes.map(d=>d.delta)});
          }
          if(x.kind==='ack'&&x.feedback.previous_result?.action_kind!==act.kind)throw Error('Action acknowledgement mismatch');
          if(data.verbose&&x.kind!=='motion')postMessage({progress:[x.kind,x.n,x.phase,x.state?.steps,x.state?.lid,x.action?.kind,x.action?.reason]});
          if(x.last)result=x.report;
        }
        if(local.kind!==e.kind)throw Error('Visual and line mismatch');
        if(e.key==='move'&&local.line!==1282)throw Error('Wrong movement branch');
        evidence.events++;
        evidence.keys[e.key]=(evidence.keys[e.key]||0)+1;
        for(const c of e.calls||[]){
          const name=c.path.split(' › ').at(-1);
          evidence.calls[name]=(evidence.calls[name]||0)+c.n;
        }
        last=e;
        if(last.last)break;
      }
      if(trace&&!firstOnly){
        if(evidence.calls.act!==evidence.actions+(result.error?1:0))throw Error('Duplicated or missing act()');
        if(!trial&&(evidence.calls.mj_step||0)!==(evidence.keys.physics||0))throw Error('Duplicated or missing mj_step()');
        if(evidence.actions!==(trial?result.steps_replayed:result.steps))throw Error('Missing decision');
        if(!trial&&evidence.steps!==result.sim_steps)throw Error('Final physics mismatch');
        if(trial&&rows.length!==65)throw Error('Missing recorded observations');
      }
    }finally{iterator.return()}
    if(trace&&first&&data.capture){
      const {w,h,rgb}=first,canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d');
      const image=ctx.createImageData(w,h);
      for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
        image.data[j]=rgb[i];image.data[j+1]=rgb[i+1];image.data[j+2]=rgb[i+2];image.data[j+3]=255;
      }
      ctx.putImageData(image,0,0);
      const bytes=new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
      const parts=[];
      for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
      visual=btoa(parts.join(''));
    }
    postMessage({result,visual,reset,...trace&&{evidence,rows}});
  }catch(error){postMessage({error:String(error.stack||error.message||error)})}
};
