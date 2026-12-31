// Served by the local Playwright harness only. Closed-loop and fixed-input
// jobs have independent workers. Only the latter receives native observations.
import {load} from './lab/fetch/golf/index.js';
import {settings} from './lab/fetch/golf/settings.js';
import {Runner} from './lab/runner.js';

let task,runner,mode;
function ensure(ok,message){if(!ok)throw Error(message)}
async function compressed(values){
  const stream=new Blob([values]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  let b='';
  for(let i=0;i<bytes.length;i+=16384)b+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(b);
}
async function run(seed){
  const {nq}=task.model,width=48+nq;
  const log=new Float64Array(500*width+39);
  runner.reset({seed});
  let decisions=0,visits=0,profile;
  const touches=[300000,300020,300095,300499].includes(seed)?[]:null;
  while(!runner.done){
    const keys=[];
    while(runner.next()){
      const s=task.diagnostic.inspect();
      keys.push(s.key);visits++;
    }
    const ops=runner.ops;
    if(!decisions){
      profile=ops.map(({line,owner,calls})=>[keys[line],owner,calls]);
      ensure(keys[0]==='o'&&keys.at(-1)==='success','Missing measurement');
      ensure(keys.length===task.lines.length&&ops.every((o,i)=>o.line===i),'Line order');
      ensure(ops.slice(1,keys.indexOf('clip')).every(o=>o.owner==='tick › play'),'Lambda owner');
      const solvers=ops[keys.indexOf('physics')].calls;
      ensure(solvers.some(x=>x.path.endsWith(' › mj_step')&&x.n===5),'Solver calls');
      ensure(solvers.some(x=>x.path.endsWith(' › mj_forward')&&x.n===1),'Forward calls');
    }
    ensure(keys.length===task.lines.length&&keys.length===ops.length,'Incomplete decision');
    const {input,raw,action,gap,clock,touched}=task.diagnostic.inspect();
    if(touches)touches.push(touched.map(x=>[x.i,x.dist]));
    const start=decisions*width;
    log.set(input,start);log.set(raw,start+39);log.set(action,start+43);
    log[start+47]=gap;log.set(task.data.qpos,start+48);
    ensure(++decisions===clock&&clock<=500,'Decision count');
  }
  const end=task.result();
  ensure(end.steps===decisions&&end.seed===seed&&end.version==='1.26.4','Result mismatch');
  ensure(end.success||decisions===500,'Premature termination');
  log.set(end.final,decisions*width);
  const data=await compressed(log.subarray(0,decisions*width+39));
  delete end.final;
  return {end,visits,profile,data,touches};
}
async function probe(command){
  const bytes=Uint8Array.from(atob(command.input),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const obs=new Float64Array(await new Response(stream).arrayBuffer());
  ensure(obs.length%39===0,'Bad diagnostic input size');
  const output=new Float64Array(obs.length/39*8);
  for(let i=0,j=0;i<obs.length;i+=39,j+=8){
    const [raw,clipped]=task.diagnostic.probe(obs.subarray(i,i+39));
    output.set(raw,j);output.set(clipped,j+4);
  }
  return compressed(output);
}

self.onmessage=async({data:command})=>{
  try{
    const {kind}=command;
    if(kind==='open'){
      ensure(!task&&['fixed','closed'].includes(command.mode),'Invalid worker mode');
      mode=command.mode;
      const params=new URLSearchParams({seed:'300000',task:command.task});
      if(command.local)params.set('fetchAssets','local');
      const options=settings(params);
      ensure(options.task===command.task&&options.local===command.local&&options.legacy,'Wrong menu route');
      task=await load({options,compare:true});
      ensure(task.camera.family==='mw-golf'&&task.raw.length===Number(options.revision),'Wrong scene or code');
      runner=new Runner(task);
      postMessage({ready:true,nq:task.model.nq,source:task.source,bytes:task.raw.length});
    }else if(kind==='run'&&mode==='closed'){
      const rows=[];
      for(const seed of command.seeds)rows.push(await run(seed));
      postMessage(rows);
    }else if(kind==='probe'&&mode==='fixed'){
      postMessage(await probe(command));
    }else throw Error('Unexpected verification command');
  }catch(e){postMessage({error:String(e.message)+'\n'+e.stack})}
};
