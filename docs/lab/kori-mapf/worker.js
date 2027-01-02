import {solver,scenarios} from './engine.js';
import {inspect} from './traffic.js';

const src='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/mapf/';
async function load(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error(name+' '+res.status);
  return name.endsWith('.wasm')?res.arrayBuffer():res.text();
}

function trace(scene,plan){
  const {frames,waits}=inspect(scene,plan);
  const {n}=scene,{method,passes}=plan,events=[];
  let cycle=0;
  function group(state){
    cycle++;
    return (pos,value,path,n=1,delay=0)=>{
      const owner=path.split(' › ').at(-1);
      events.push({cycle,pos,value:String(value),owner,calls:[{path,n}],cycleEnd:!!delay,delay,...state});
    };
  }
  const start=group({});
  start(1,n,'Planner › Map::dist',n);
  start(2,passes[0].risk+' / '+n,'Planner',1,480);
  events[0].record={plan,frames,waits};
  const run='Planner::run',sipp=run+' › Sipp::plan';
  for(const pass of passes){
    const {attempt,order,jobs}=pass,open=group({attempt});
    if(attempt>1)open(6,'#'+(order[0].id+1),run+' › rotate');
    else open({risk:3,s_repair:4,volume:5}[method],order.slice(0,3).map(r=>'#'+(r.id+1)).join(' → '),run+' › Planner::order');
    open(7,pass.budget,run+' › Sipp::reset',1,attempt===1?380:710);
    for(const [index,job] of jobs.entries()){
      const stop=group({attempt,index});
      stop(8,'#'+(job.id+1),sipp);
      stop(9,job.calls,sipp+' › windows',job.calls);
      if(job.pops)stop(10,job.pops,sipp);
      if(job.delays)stop(11,job.delays,sipp);
      if(job.swaps)stop(12,job.swaps,sipp);
      if(!job.route.length)stop(14,'#'+(job.id+1),run,1,650);
      else{
        stop(13,job.route.length-1,sipp);
        stop(15,job.route.length,run+' › Sipp::reserve',1,index===0?200:8);
      }
    }
  }
  group({solved:true})(16,plan.expanded,run,1,400);
  for(const frame of frames){
    const {t,waiting,parked}=frame,tick=group({t});
    tick(17,t,'inspect');
    tick(18,n,'inspect › at',n*2);
    tick(19,n,'inspect › Map.has',n);
    if(parked<scene.n)tick(20,waiting,'inspect');
    tick(21,parked+' / '+n,'inspect',1,t===0?540:n===100?155:70);
  }
  events.at(-1).last=true;
  return events;
}
let solve,jobs,queue;
self.onmessage=async({data:{type,payload,count,seq,untilCycle}})=>{
  try{
    if(type==='boot'){
      const names=['pp.cpp','sipp.h','grid.h','traffic.js'];
      const [bin,input,...texts]=await Promise.all(['planner.wasm','selected.txt',...names.map(n=>n==='traffic.js'?n:'src/'+n+(n==='pp.cpp'?'.txt':''))].map(load));
      solve=await solver(bin);jobs=scenarios(input);
      const files=Object.fromEntries(names.map((n,i)=>[n,{text:texts[i],link:n==='traffic.js'?
        'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/kori-mapf/traffic.js':src+n}]));
      postMessage({type:'ready',info:{files,jobs}});return;
    }
    if(type==='start'){
      const scene=jobs[payload.fleet];
      queue=trace(scene,solve(scene,payload.priority));
    }
    const take=untilCycle?queue.findIndex(e=>e.cycleEnd)+1:count;
    postMessage({type:'batch',seq,batch:queue.splice(0,take)});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
