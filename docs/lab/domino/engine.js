import {solver,world} from '../vendor/mj315/index.js';
import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import manifest from './manifest.js';

const {repo,sha,models,sources}=manifest;
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const bridge='cbd060ea14670300c0ffd23e641d541d5cc6267924696ee4b7ffd1675030d14a';
export const valid=k=>Number.isInteger(k)&&(k===50006||k>=36000&&k<37000||k>=65000&&k<65256);

async function local(name,key,signal,zip){
  const res=await fetch(new URL(name+'?v='+key.slice(0,12),import.meta.url),{signal});
  if(!res.ok)throw Error('Domino · '+name+' · HTTP '+res.status);
  const data=zip?new Response(res.body.pipeThrough(new DecompressionStream('gzip'))):res;
  return verified(await data.arrayBuffer(),key);
}

async function upstream(signal){
  const files=await Promise.all(Object.entries(sources).map(async([path,digest])=>{
    const file='domino-'+path.split('/').at(-1)+'.txt';
    const text=decode(await original({repo,sha,path,digest,signal,file,timeout:18000}));
    return [path,{text,link:'https://github.com/'+repo+'/blob/'+sha+'/'+path}];
  }));
  return Object.fromEntries(files);
}

export async function init(signal){
  const [py,files,code,engines]=await Promise.all([runtime(),upstream(signal),
    local('instrument.py',bridge,signal,false),Promise.all([solver(signal),solver(signal)])]);
  let stages=[],key;
  const buffers=new Map();
  const arena={
    key:()=>key,
    reset(lane,qpos,qvel){
      const sim=stages[lane],e=engines[lane];
      sim.mj_resetData();
      sim.data.qpos.set(qpos.toJs());
      sim.data.qvel.set(qvel.toJs());
      if(!sim.data.qpos.every(Number.isFinite)||!sim.data.qvel.every(Number.isFinite)||sim.data.qpos[2]!==.5)throw Error('Bad state '+sim.data.qpos.slice(0,9));
      try{sim.mj_forward()}catch(e){throw Error('Initial pose '+sim.data.qpos.slice(0,9)+' '+e.message)}
      return Array.from({length:e.ncon()},(_,i)=>[e.contact_geom(i,0),e.contact_geom(i,1),e.contact_dist(i)]);
    },
    step(lane,count){
      const sim=stages[lane];
      try{for(let i=0;i<count;i++)sim.mj_step()}catch(e){throw Error('Step '+lane+' '+sim.data.time+' '+e.message)}
    },
    axis(lane){
      const {model,data}=stages[lane];
      return Array.from({length:model.nbody},(_,i)=>data.xmat[i*9+8]);
    }
  };
  py.registerJsModule('arena',arena);
  py.runPython(decode(code));
  py.globals.get('install')(files['base.py'].text,files['sim.py'].text,files['evolve/final.py'].text);
  const begin=py.globals.get('start'),advance=py.globals.get('advance');
  async function prepare(seed){
    if(!valid(seed))throw RangeError('Unknown layout');
    const next=seed<60000?'14-62':seed%2?'20-77':'20-47';
    if(next!==key){
      if(!buffers.has(next))buffers.set(next,await local(next+'.bin',models[next],signal,true));
      for(const w of stages)w.model.delete();
      stages=engines.map(e=>world(e,new Uint8Array(buffers.get(next))));
      if(stages.some(s=>s.model.nbody!==(seed<60000?15:21)||s.model.opt.timestep!==.003))throw Error('Mismatched arena');
      key=next;
    }
    begin(seed);
  }
  async function run({seed},audit=false){
    await prepare(seed);
    return (function*(){
      let cycle=1;
      for(;;){
        let v;
        try{v=JSON.parse(advance())}catch(e){throw Error(cycle+' / '+stages.map(s=>s.data.time)+' / '+e.message)}
        const {pos,frames,results,last}=v;
        v.cycle=cycle;
        v.owner=pos===16?'layout':pos<=8?'act':'run';
        v.calls=v.calls.map(([path,n])=>({path,n}));
        if(pos===25||pos===27){
          if(!audit)v.poses=stages.map(s=>s.data.qpos.slice());
        }
        if(pos===25||pos===29||last){v.cycleEnd=true;cycle++}
        if(pos<=16||pos===27&&Math.max(...frames)%3!==0)v.yieldFrame=true;
        v.delay=last?1:pos===25?470:pos===27||pos===29?30:pos===7?1250:pos===8?1050:pos===4?290:540;
        if(results?.some(x=>x&&x[0])&&pos===29&&results.some(x=>x===null)){
          // A stopped board is retained. Only its peer continues stepping.
          v.stopped=results.map(Boolean);
        }
        yield v;
        if(last)return;
      }
    })();
  }
  async function check({seed}){
    const result={seed,accelerated:!!engines[0].probe};
    for(const event of await run({seed},true)){
      if(event.pos===7)result.i=event.i;
      if(event.pos===8)result.angle=event.angle;
      if(event.last)result.pair=event.results;
    }
    return result;
  }
  return {info:{files,accelerated:!!engines[0].probe},run,check};
}
