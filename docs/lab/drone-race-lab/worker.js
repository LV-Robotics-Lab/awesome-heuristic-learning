import open from '../q4flight/mj.js';
import {sources,compile,scenario} from './source.js';
import {sha} from './pins.js';
import {recorder} from './instrument.js';

let runtime;
export function run(mj,api,config){
  const {track,options}=scenario(api,config);
  const taps=recorder(api.pack);
  globalThis.__fx=taps;
  let r;
  try{r=api.simulate(mj,track,options)}
  finally{delete globalThis.__fx}
  const {cycles,ticks,poses}=taps;
  if(poses.length!==ticks.length||cycles.length!==r.observations.length)throw Error('Incomplete flight trace');
  for(let i=0;i<cycles.length;i++){
    const {t,rgb,refs}=r.observations[i];
    Object.assign(cycles[i],{t,rgb,refs:refs.map(x=>x.p)});
  }
  const {observations,frames,...stats}=r;
  const initial={...frames[0],min:frames[0].gap,peak:0};
  const gates=track.gates.map(g=>{
    const gate=api.geometry(g);
    return {...g,points:gate.vertices.map(x=>x.toArray()),lights:api.beacon(gate).map(x=>x.toArray())};
  });
  return {cycles,ticks,poses,initial,gates,stats,colors:api.colors,motors:api.motors.map(x=>x.toArray()),
    radius:api.rotorRadius,speed:options.speed,seed:options.seed,rule:options.rule};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data:{id,config}})=>{
    try{
      runtime??=Promise.all([open(),sources(new AbortController().signal,(n,total)=>postMessage({id,n,total}))
        .then(async texts=>{
          const api=await compile(texts);
          postMessage({id,files:texts,sha});
          return api;
        })]);
      const [mj,api]=await runtime;
      postMessage({id,running:true});
      const result=run(mj,api,config);
      const buffers=result.cycles.flatMap(c=>c.raw?[c.raw.buffer,c.rgb.buffer]:[c.rgb.buffer]);
      postMessage({id,result},buffers);
    }catch(err){postMessage({id,error:String(err?.message||err)})}
  };
}
