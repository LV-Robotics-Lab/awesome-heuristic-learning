import {browserRun} from './serve.mjs';
import {writeFileSync} from 'node:fs';

await browserRun(async(page,base,chrome)=>{
  const result=await page.evaluate(async()=>{
    const [source,{simulation},{Di,B0},{patterns}]=await Promise.all([
      import('/lab/rocket/source.js'),import('/lab/rocket/sim.js'),
      import('/rocket-chairs/app.js'),import('/lab/rocket/layout.js')]);
    const r=await fetch('/inhand/mj332.bin');
    const wasm=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const engine=await B0({wasmBinary:new Uint8Array(wasm)});
    const files=await source.resources(new AbortController().signal);
    const port=simulation(files),bank=new Uint8Array(files.arena);
    const runs=[];
    const arrays=['q','v','clock','ctrl','contact','landed','targets','owners','touchPad',
      'stable','pursuers','upset','displaced','signals'];
    const scalars=['ticks','count','switches','contests','phase','reason','failedRocket','filledAt','safeSteps','capacity','pattern'];
    const opCount={};
    let decisions=0,steps=0,exactValues=0;
    function check(seed,opts){
      const ref=new Di(engine,bank,seed,opts);
      ref.decide();
      const state=port.reset(seed,opts);
      const where=()=>JSON.stringify([seed,opts,state.ticks,state.pattern]);
      const fail=(k,x,y)=>{throw Error(where()+' '+k+' expected '+x+' got '+y)};
      function match(){
        for(const k of scalars){
          if(state[k]!==ref[k])fail(k,ref[k],state[k]);
        }
        if(state.n!==ref.n||state.m!==ref.p)fail('n,m',[ref.n,ref.p],[state.n,state.m]);
        for(const k of arrays){
          const a=ref[k],b=state[k];
          if(a.length!==b.length)fail(k+'.length',a.length,b.length);
          for(let i=0;i<a.length;i++)if(a[i]!==b[i])fail(k+'['+i+']',a[i],b[i]);
          exactValues+=a.length;
        }
        const frame=port.frames.at(-1);
        if(frame.first||frame.substep===1){
          decisions++;
          frame.events.forEach((ops,i)=>{
            for(const {op} of ops)opCount[op]=(opCount[op]||0)+1;
            if(frame.before.landed[i]>=0){
              if(ops.length!==2||ops[1].op!=='rest')fail('landed',2,ops.length);
            }else{
              if(ops.at(-1).op!=='write')fail('active','write',ops.at(-1).op);
              const [k,...motors]=ops.at(-1).args;
              if(k!==frame.issued.targets[i])fail('target trace',frame.issued.targets[i],k);
              motors.forEach((v,j)=>{if(v!==frame.issued.ctrl[4*i+j])fail('motor trace',frame.issued.ctrl[4*i+j],v)});
            }
          });
        }
      }
      match();
      if(JSON.stringify(state.pads)!==JSON.stringify(ref.pads))fail('pads',ref.pads,state.pads);
      while(!ref.done&&ref.ticks<1200){
        ref.step();port.step();steps++;match();
      }
      if(!port.done||!ref.done)fail('finish',true,port.done);
      runs.push({seed,rockets:state.n,pads:state.m,pattern:state.pattern,config:opts,
        ticks:state.ticks,phase:state.phase,reason:state.reason,failedRocket:state.failedRocket,
        count:state.count,capacity:state.capacity,switches:state.switches,filledAt:state.filledAt,
        safeSteps:state.safeSteps});
      ref.dispose();
    }
    for(const seed of [74,0,1,2,3,4,5,12,42,100,127,4294967295])check(seed,{rockets:12,pads:10});
    for(const seed of [74,0,1,5,17,46,94,108,158,195,200,2027])check(seed,{});
    for(const pattern of patterns){
      for(const [rockets,pads] of [[4,16],[8,8],[16,4],[16,16]])check(74,{rockets,pads,pattern});
    }
    // The published 16-to-15 category had the most failures per trial.
    for(let seed=0;seed<512;seed++)check(seed,{rockets:16,pads:15});
    port.close();
    return {sha:source.sha,engine:engine._version(),sourceDigests:source.digests,runs,arrays,scalars,
      steps,decisions,exactValues,opCount,successes:runs.filter(r=>r.phase==='success').length};
  });
  console.log(JSON.stringify({chrome,runs:result.runs.length,steps:result.steps,cycles:result.decisions,
    exactValues:result.exactValues,opCount:result.opCount,successes:result.successes,
    first:result.runs[0],failure:result.runs.find(x=>x.reason)},null,2));
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({chrome,...result},null,2)+'\n');
});
