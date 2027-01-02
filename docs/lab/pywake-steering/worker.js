import {runtime} from '../jepa2265/source.js';
import {pinned} from '../jepa2265/simulation.js';

const project='travisergodic/pywake-heuristic-learning';
const revision='fa663ec448ffd92fb69ff818fd91538db9f8e32e';
const paths=[
  ['env.py',11961,'974fa46e5a9fd638ea31dbfa6c391adbf7fd87e2dbb92b63eed3cc5280e084d4'],
  ['policies/v20_restart.py',5840,'06488ec4c3e2df379001e9101e3eabefae77755aa0599fdb2ab76a4f4343a7ac'],
  ['policies/v00_greedy.py',191,'538edb45e99261308f93d9cf04023dd8c81745227257f67b34245483b54df725']
];
let begin,pull,meta,cache,energy,baseline;
async function local(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error(name+' HTTP '+res.status);
  return [name,await res.text()];
}
async function original([file,size,sha]){
  const name=file.split('/').at(-1);
  const bytes=await pinned({repo:project,rev:revision,path:'wake_hl/'+file,size,sha,
    local:'pywake-'+name.replace('.py','.txt')},new AbortController().signal);
  return [name,new TextDecoder('utf-8',{fatal:true}).decode(bytes)];
}
async function boot(){
  const [py,[,trace],...files]=await Promise.all([runtime(),local('trace.py'),...paths.map(original),
    ...['sites.json','dtu.json','offshore.py'].map(local)]);
  const src=Object.fromEntries(files);
  const ready=py.runPython(trace+'\nprepare');
  ready(JSON.stringify(src));ready.destroy();
  begin=py.globals.get('begin');pull=py.globals.get('pull');
  postMessage({type:'ready',info:{src,project,revision,numpy:py.runPython('np.__version__')}});
}
function start(name){
  meta=JSON.parse(begin(name));
  cache=[];energy=baseline=0;
}
function frame(){
  const [cycle,boundary,end,ops]=JSON.parse(pull());
  let sweeps=0,shown=false;
  for(const [j,e] of ops.entries()){
    e.cycle=cycle;e.baseline=j<boundary;
    if(j===0)e.meta=meta;
    if(e.pos===111){
      sweeps++;
      const first=cycle===1&&sweeps%meta.pos.length===1;
      const changed=!shown&&e.picked!==0&&(cycle===1||cycle%6===0);
      if(first||changed){e.yieldFrame=true;shown=true}
    }
    if(cycle===1&&(e.pos===443&&e.baseline||e.pos===70||e.pos===72))e.yieldFrame=true;
    if(e.pos===443){
      if(e.baseline)baseline+=e.mw/6;
      else energy+=e.mw/6;
    }
  }
  Object.assign(ops.at(-1),{cycleEnd:true,last:end,energy,reference:baseline});
  return ops;
}
onmessage=async ({data:d})=>{
  try{
    if(d.type==='boot'){await boot();return}
    if(d.type==='start')start(d.payload.seed);
    if(!cache.length)cache=frame();
    // Yield whole, already executed decisions during play. Stepping and review expose every stop.
    const i=d.untilCycle?cache.findIndex(e=>e.yieldFrame||e.cycleEnd)+1:Math.min(d.count,cache.length);
    postMessage({type:'batch',seq:d.seq,batch:cache.splice(0,i)});
  }catch(e){postMessage({type:'error',seq:d.seq,why:String(e)})}
};
