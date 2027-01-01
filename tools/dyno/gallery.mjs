// Exercise the production worker, its actual Runner, the two language modes,
// the knee breakpoint, one-operation stepping and complete closed-loop runs.
import {local} from './local.mjs';
import assert from 'node:assert/strict';
const app=await local();
try{
  for(const [race,zh] of [['sonnet',false],['opus',true],['fable',false],['haiku',true]]){
    const summary=await app.page.evaluate(async({race,zh})=>{
      const w=new Worker('/lab/worker.js',{type:'module'});
      function call(action,args={}){
        return new Promise((resolve,reject)=>{
          w.onerror=e=>reject(Error(e.message));
          w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
          w.postMessage({action,...args});
        });
      }
      try{
        const init=await call('start',{id:'dyno-g1',zh,options:{race,raceSeed:100}});
        if(init.typed?.length!==2||init.guide.notes.length!==init.lines.length)throw Error('Missing source');
        if(init.shapes.length!==35||init.shapes.some(s=>s.type!==7))throw Error('Mesh count '+init.shapes.length);
        const knee=await call('checkpoint');
        if(knee.done||!knee.checkpoint||knee.race.steps<399)throw Error('Missed inspection point');
        if(!/knee|_leg/.test(init.lines[knee.line].toLowerCase()))throw Error('Wrong breakpoint '+init.lines[knee.line]);
        const acts=knee.trace.ops.at(-1).calls?.map(x=>x.path)??[];
        if(!acts.some(c=>c.endsWith('turn_left_knee')))throw Error('Missing call path '+acts.slice(-4));
        let advanced=false;
        for(let i=0;i<40;i++){
          const s=await call('step'),text=init.lines[s.line];
          const same=knee.pos.every((x,j)=>x===s.pos[j])&&knee.rot.every((x,j)=>x===s.rot[j]);
          if(text==='mujoco.mj_step(m, d)'){
            if(same||s.race.steps!==knee.race.steps+1)throw Error('Stale pose');
            advanced=true;
            break;
          }
          if(!same||s.time!==knee.time)throw Error('Pose changed on '+text);
        }
        if(!advanced)throw Error('Missing solver step');
        const out=[];
        for(let seed=100;seed<=(window.lastSeed??119);seed++){
          const s=await call('reset',{seed});
          if(s.race.seed!==seed||s.race.steps||s.race.end)throw Error('Bad reset');
          const done=await call('finish');
          if(!done.done||!done.finished||!done.race.end)throw Error('Missing score');
          const {end,steps,fastest,at_end_of_joint,metres,sideways}=done.race;
          out.push({player:race,seed,steps,end,fastest,at_end_of_joint,metres,sideways});
        }
        return out;
      }finally{w.terminate()}
    },{race,zh});
    for(const row of summary)console.log(JSON.stringify(row));
  }
  assert.deepEqual(app.errors,[]);
}finally{await app.close()}
