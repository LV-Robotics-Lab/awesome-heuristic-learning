import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {pins} from './sources.js';

const observer='b6ee32975ae4001639816617b883bf67a9f288aaa764b20f9ccdcdad081f0ae7';
async function boot(files){
  const adapter=async()=>{
    const r=await fetch(new URL('observe.py?v='+observer.slice(0,10),import.meta.url));
    if(!r.ok)throw Error('Observer HTTP '+r.status);
    return new TextDecoder().decode(await verified(await r.arrayBuffer(),observer));
  };
  const [py,src]=await Promise.all([runtime(['pillow']),adapter()]);
  for(const [path,digest] of Object.entries(pins)){
    const bytes=new TextEncoder().encode(files[path]);
    await verified(bytes,digest);
    const name='/hcu/'+path;
    py.FS.mkdirTree(name.slice(0,name.lastIndexOf('/')));
    py.FS.writeFile(name,bytes);
  }
  py.runPython(src);
  run=py.globals.get('run_case');
  const jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&
    typeof run.callPromising==='function';
  return {...JSON.parse(py.runPython('describe()')),jspi};
}

let run,meta,trial;
const stop='{"cancel":true}';
function respond(id,data){postMessage({id,data})}
function error(id,err){postMessage({id,error:String(err.message||err).slice(-720)})}
function startSuspending(t){
  // The policy's original call is still on the stack when a command reaches
  // the page. Only the next incoming message can satisfy the outstanding RPC.
  self.hcuGate=text=>new Promise(resolve=>{
    if(t.cancelled){resolve(stop);return}
    t.resume=resolve;
    respond(t.id,JSON.parse(text));
  });
  t.running=run.callPromising(t.seed,t.stage).then(text=>{
    if(!t.cancelled)respond(t.id,JSON.parse(text));
  }).catch(e=>{if(!t.cancelled)error(t.id,e)});
}

function prefix(t){
  const op=JSON.parse(run(t.seed,t.stage,JSON.stringify(t.history)));
  t.last=op;
  respond(t.id,op);
}

async function handle({type,id,files,seed,stage,forcePrefix,value}){
  if(type==='boot'){
    meta=await boot(files);respond(id,meta);return;
  }
  if(type==='start'){
    if(trial){
      trial.cancelled=true;
      trial.resume?.(stop);
      await trial.running;
    }
    const t=trial={id,seed,stage,history:[],suspend:meta.jspi&&!forcePrefix};
    if(t.suspend)startSuspending(t);
    else prefix(t);
    return;
  }
  if(type!=='reply'||!trial)throw Error('No pending command');
  trial.id=id;
  if(trial.suspend){
    const resume=trial.resume;
    trial.resume=null;
    if(!resume)throw Error('Policy did not request input');
    resume(JSON.stringify({value}));
  }else{
    trial.history.push({op:trial.last.op,args:trial.last.args||[],value});
    prefix(trial);
  }
}

let jobs=Promise.resolve();
self.onmessage=({data})=>{
  jobs=jobs.then(()=>handle(data)).catch(e=>error(data.id,e));
};
