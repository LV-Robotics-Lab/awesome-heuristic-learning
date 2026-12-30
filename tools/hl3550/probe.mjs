import init from '../../docs/lab/vendor/mj42/init.js';
import {controller} from '../../docs/lab/hl3550/controller.js';
async function runtime(){
  const stream=await fetch(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url));
  const wasmBinary=await new Response(stream.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  return {mj,runtimeCode:await controller(mj,new AbortController().signal)};
}
import {bind} from '../../docs/lab/hl3550/index.js';
import {Runner} from '../../docs/lab/runner.js';

function physical(m,task,mj){
  const names=['active_letter_block','rubiks_top','marker','perturb_block','airpod'];
  const id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,names[task]),g=m.body_geomadr[id];
  const values=[m.body_mass[id],...m.body_inertia.slice(id*3,id*3+3)];
  for(let i=0;i<m.body_geomnum[id];i++)values.push(m.geom_friction[(g+i)*3]);
  if(task===1){
    const j=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT.value,'j_cube_top');
    const d=m.jnt_dofadr[j];values.push(m.dof_damping[d],m.dof_frictionloss[d]);
  }
  return values;
}

function trial(code,[task,mode,seed],mj){
  const seen=new Set(),calls=new Map(),hits={};
  let plan,first,rereads=0,retry=0,latest=-1,steps=0,touches=0,ops=0,span=0;
  const observed={...code,next(){
    const e=code.next();
    if(typeof e!=='boolean'){
      const {kind,no,p}=e;
      seen.add(kind);
      if(no<=73){
        if(!Number.isInteger(no)||no<1||e.span[1]<=e.span[0])throw Error('Invalid policy span');
        span++;
      }
      if(kind==='infer')plan=p;
      if((kind==='track'||kind==='command')&&!first)first=p;
      if(kind==='channels'||kind==='reread'){
        const at=kind==='channels'?p[0]:p[1];
        if(at!==latest)rereads++;
        latest=at;
      }
      if(kind==='retry')retry++;
      if(kind==='rgb'){
        if(p[0]!==++steps)throw Error('Out-of-order image');
        if(p[1]!==null&&p[0]<=hits.fire+6)touches=Math.max(touches,p[1]);
      }
      if(kind==='fire')hits.fire=p[0];
    }
    return e;
  }};
  const run=bind(observed,{task,perturb:!!mode,seed},en=>en,true);
  const runner=new Runner(run);
  const rgb=run.detail().hl3550.pixels;
  if(rgb.length!==128*128*3)throw Error('Camera shape');
  const qpos=[...run.data.qpos],params=physical(run.model,task,mj);
  while(!runner.done){
    while(runner.next()){
      ops++;
      if(/NaN|undefined|Infinity/.test(runner.event.value))throw Error('Non-finite trace output');
      for(const {path,n} of runner.ops.at(-1).calls||[])calls.set(path,(calls.get(path)||0)+n);
    }
    if(runner.count>160)throw Error('Horizon');
  }
  const result=run.result(),n=runner.count;
  const count=k=>calls.get('tick › '+k)||0;
  const measures={acts:count('act'),solves:count('Arena.step › mj_step'),
    ik:count('Arena.step › _solve_arm_ik'),grades:count('Arena.step › Arena._evaluate_task'),
    renders:count('Arena.step › Arena._render_ego_rgb › Renderer.render'),
    strikes:count('Arena.step › Arena._trigger_task3_perturbation')};
  if(steps!==n||result.steps!==n||measures.acts!==n||measures.solves!==8*n||measures.ik!==8*n||
      measures.grades!==n||measures.renders!==n||measures.strikes!==Number(task===3)||
      Math.abs(run.data.time-.024-.016*n)>1e-9)
    throw Error('Call counts '+JSON.stringify({n,measures,paths:[...calls.keys()]}));
  const output={...result,mode,physical:params,qpos,plan,first,...measures,imagesRead:rereads,lastImageRead:latest,
    retry,travel6:touches,ops,span,seen:[...seen],paths:[...calls.keys()]};
  if(seed%25===0){
    runner.reset();
    const reset=run.detail().hl3550.pixels;
    if(!rgb.every((v,i)=>reset[i]===v))throw Error('Different reset RGB');
    runner.step();
    if(run.time()!=='0.000 s'||runner.ops.length!==1||run.detail().hl3550.focus?.line!==14)
      throw Error('First line modified the physical state');
  }
  return output;
}

self.onmessage=async({data})=>{
  let code;
  try{
    const {mj,runtimeCode}=await runtime();
    code=runtimeCode;
    for(const row of data)self.postMessage(trial(code,row,mj));
    self.postMessage({done:true});
  }catch(e){self.postMessage({error:e.stack||String(e)})}
  finally{code?.dispose()}
};
