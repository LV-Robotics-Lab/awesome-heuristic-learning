// Compare the deployed generator with oceanhao/card's pinned, unmodified
// browser worker. The server refuses mismatched sources before worker launch.
import {writeFileSync} from 'node:fs';
import {browserRun} from './serve.mjs';

await browserRun(async(page,base,chrome)=>{
  const output=await page.evaluate(async()=>{
    const [{Runner},{resources,sha,repo},{session}]=await Promise.all([
      import('/lab/runner.js'),import('/lab/envpool/card/source.js'),import('/lab/envpool/card/index.js')
    ]);
    const worker=new Worker('/humanoid/assets/episode.worker.js');
    let serial=0;
    function ask(op,params){
      const id=++serial;
      return new Promise((resolve,reject)=>{
        worker.onmessage=({data})=>{
          if(data.id!==id)return;
          data.error?reject(new Error(data.error)):resolve(data.result);
        };
        worker.onerror=event=>reject(new Error(event.message));
        worker.postMessage({id,op,...params});
      });
    }
    const seeds=[0,42,74];
    const runs=[],max={},trace={};
    let steps=0,ops=0;
    for(const mode of ['balance','score','handstand']){
      const files=await resources(mode,new AbortController().signal);
      let switched=false;
      for(const trial of ['free','side']){
        const task=session(mode,trial,files,a=>a),runner=new Runner(task);
        for(const seed of seeds){
          const op=switched?'reset':serial?'switch':'init';
          let reference=await ask(op,{mode,seed,source:files.program});
          switched=true;
          runner.reset(seed);
          function check(ok,name){
            if(!ok)throw Error([mode,trial,seed,'step',reference.step,name].join(' '));
          }
          function compare(name,actual,expected){
            const err=Math.abs(actual-expected);
            max[name]=Math.max(max[name]||0,err);
            if(err!==0)check(false,name+' '+actual+' vs '+expected);
          }
          function vector(name,actual,expected){
            check(actual.length===expected.length,'dimension '+name);
            for(let k=0;k<actual.length;k++)compare(name,actual[k],expected[k]);
          }
          function match(frame){
            for(const [key,value] of Object.entries({step:frame.steps,score:frame.total,x:frame.distance,
              vx:frame.speed,height:frame.height,reward:frame.reward,effort:frame.effort})){
              compare(key,value,reference[key]);
            }
            vector('motor',frame.applied,reference.action);
            vector('bodyPosition',task.data.body,reference.p);
            vector('bodyQuaternion',task.data.rotation,reference.q);
            check(!!frame.cause===reference.terminated,'health');
            check(runner.done===(reference.terminated||reference.truncated),'finish');
          }
          let frame=task.detail().card;
          match(frame);
          let pushes=0,loads=0,seenContact=false;
          while(!runner.done){
            const k=frame.steps;
            check(k<1000,'step limit');
            const pulse=trial==='side'&&k>=300&&k<306;
            const push=pulse?{body:1,point:[0,0,0],force:[0,mode==='handstand'?6:95,0]}:null;
            const next=ask('step',{count:1,push});
            while(runner.next()){}
            frame=task.detail().card;
            const log=runner.state().trace;
            steps++;
            ops+=log.ops.length;
            check(log.seq===k+1&&log.complete,'trace sequence');
            const entries=log.ops.flatMap(op=>op.calls||[]);
            const count=name=>entries.reduce((n,item)=>n+(item.path.endsWith(' › '+name)?item.n:0),0);
            check(count('observe')===1&&count('mj_step')===1&&count('d.ctrl.set')===1,'step calls');
            check(count('set_torso_force')===+pulse,'push calls');
            check(frame.last==='result','final line');
            if(frame.table){
              loads++;
              const rows=frame.table.gains;
              check(k===0&&rows.length===17&&rows.every(r=>r.length===({handstand:41,score:17,balance:18})[mode]),'feedback shape');
            }
            if(mode==='handstand')check(frame.phase===(k+1)%17,'phase');
            if(pulse)pushes++;
            if(frame.observedForce.some(x=>x!==0))seenContact=true;
            if(k===301&&pulse&&!trace[mode])trace[mode]=entries.map(c=>c.path);
            if(k===299||k===305)check(task.checkpoint(k===299?'before':'after'),'jump mark');
            reference=await next;
            match(frame);
          }
          check(loads===1,'load count');
          runs.push({mode,trial,seed,steps:frame.steps,total:frame.total,distance:frame.distance,
            end:frame.cause||'time',pushes,seenContact});
        }
      }
    }
    worker.terminate();
    return {repo,sha,reference:'humanoid/assets/episode.worker.js',seeds,steps,ops,max,trace,runs};
  });
  const data={chrome,...output};
  writeFileSync(new URL('verification.json',import.meta.url),JSON.stringify(data,null,2)+'\n');
  console.log({chrome,steps:data.steps,max:data.max});
  console.table(data.runs);
});
