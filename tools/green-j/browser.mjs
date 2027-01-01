import {fileURLToPath} from 'node:url';
import {launch} from './serve.mjs';
import {settings,layouts,revisions,paints} from '../../docs/lab/green-j/inputs.js';

const selected=(source,filter)=>filter?source.filter(k=>filter.split(',').includes(String(k))):source;

export async function start(){
  const [{Runner},{load},{default:init},r,{runtime}]=await Promise.all([
    import('/lab/runner.js'),import('/lab/green-j/index.js'),import('/lab/vendor/mj42/init.js'),
    fetch('/lab/vendor/mj42/mujoco.bin'),import('/lab/jepa2265/source.js')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),interpreter=await runtime();
  globalThis.batch={mj,interpreter,Runner,load};
  return {physics:mj.mj_versionString(),python:interpreter.runPython('import sys,numpy\nsys.version.split()[0]+" / NumPy "+numpy.__version__')};
}

export async function test(options){
  const {mj,interpreter,Runner,load}=globalThis.batch;
  const task=await load({mj,options,interpreter}),runner=new Runner(task);
  const {indices,model:m,data:d}=task;
  function check(ok,why){if(!ok)throw Error(why+' '+JSON.stringify(options)+' '+d.time)}
  const length=task.raw.split('\n').length;
  const kind=Object.fromEntries(Object.entries(indices).map(([k,i])=>[i,k]));
  async function sha(data){
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    return Array.from(hash,k=>k.toString(16).padStart(2,'0')).join('');
  }
  const initial=await sha(new Float64Array([d.qpos,d.qvel,d.ctrl,m.cam_pos,m.geom_friction,m.body_mass,m.body_inertia,[task.trigger]]
    .flatMap(v=>Array.from(v))));
  const calls=[],controls=new Float64Array(30000*14),positions=new Float64Array(3000*m.nq);
  const frames=new Uint8Array(100*230401),counter={},decisions=[];
  let steps=0,count=0,saved=0,pending=false,expected='',request=null;
  try{
    while(!runner.done){
      const t0=d.time;
      if(!runner.next())continue;
      const stage=kind[runner.event.line];
      check((stage==='step')===(d.time!==t0),'Integration line');
      check((stage==='score'||stage==='timeout')===(task.result()!==null),'Early result');
      counter[stage]=(counter[stage]||0)+1;
      if(expected)check(expected===stage||stage==='timeout','Expected '+expected);
      expected='';
      if(stage==='step'){
        controls.set(d.ctrl,14*steps++);
        if(steps%10===0){positions.set(d.qpos,saved);saved+=m.nq;expected='sample'}
      }
      if(['action','head','wrist','stop','request','see'].includes(stage)){
        const {paired:p,green:g}=task.detail();
        check(p.stage===stage&&p.steps===steps,'Desynchronized detail');
        check(!!p.pixels===(stage==='see'),'Pixels out of sync');
        if(stage==='see'){
          const eye=['head','wrist0','wrist1'].indexOf(p.which);
          check(p.pixels.length===230400&&p.at===steps&&eye===request,'Camera');
          const off=calls.length*230401;
          frames[off]=eye;frames.set(p.pixels,off+1);count=off+230401;
          calls.push([steps,eye]);pending=true;
        }else{
          const op=runner.log.calls||[];
          check(op.some(o=>o.path.endsWith('policy.send')),'Missing policy call');
          if(stage!=='stop')check(Number.isInteger(p.line)&&p.line>0&&p.line<=length,'Yield line');
          if(pending){
            const u=g.latest;
            check(g.mask?.length===76800&&u.eye===request&&u.seen===calls.length,'Mask and RGB');
            check(op.some(o=>o.path.endsWith(' › Q')),'Missing Q resume');
            const counts=[0,0,0,0];
            for(const bits of g.mask)for(let i=0;i<4;i++)counts[i]+=(bits>>i)&1;
            check(counts.every((n,i)=>n===u.counts[i]),'Mask count');
            check(p.visits.includes(u.qline),'Q source line');
            decisions.push([u.eye,u.qline,u.policyLine||null,u.c??null,u.destination??null]);
            if(stage!=='stop'&&stage!=='request')check(stage===(request?'wrist':'head'),'Command type');
            pending=false;
          }else check(!g.mask,'Stale mask');
          if(stage==='request'){
            request=['head','wrist0','wrist1'].findIndex(s=>runner.event.value.endsWith(s));
            expected='see';
          }else if(stage==='stop'){
            expected='score';
          }else expected='ctrl';
        }
      }
    }
    check((counter.ctrl||0)===steps&&(counter.see||0)===calls.length,'Step count');
    check((counter.sample||0)===Math.floor(steps/10),'Sample count');
    const result=task.result();
    check(result&&(!pending||result.error==='timeout'),'Missing result');
    return {layout:options.layout,paint:options.paint,edit:options.revision,result,steps,calls,initial,
      actions:await sha(controls.subarray(0,14*steps)),rgb:await sha(frames.subarray(0,count)),
      qpos:await sha(positions.subarray(0,saved)),decisions};
  }finally{task.dispose()}
}

if(process.argv[1]===fileURLToPath(import.meta.url))await launch(async(page,origin,version)=>{
  let first=true;
  for(const layout of selected(layouts,process.argv[2])){
    const time=Date.now();
    await page.goto(origin+'/empty');
    const versions=await page.evaluate(start);
    if(first){console.error('Chrome',version,versions);first=false}
    for(const paint of selected(paints,process.argv[3])){
      for(const revision of selected(revisions,process.argv[4])){
        const options=settings(new URLSearchParams({layout,revision,paint}));
        const row=await page.evaluate(test,options);
        console.log(JSON.stringify(row));
      }
    }
    console.error('YQ #'+layout,((Date.now()-time)/1000).toFixed(1)+' s');
  }
});
