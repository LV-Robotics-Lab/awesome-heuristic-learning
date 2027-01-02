// Compare the module worker with a separate, uninstrumented MuJoCo state.
import {start} from '../nero/chrome.mjs';
import {writeFileSync} from 'node:fs';
const browser=await start();
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(180000);
  await page.goto((process.env.BASE||'http://127.0.0.1:4325/')+'lab/kori-metaworld/LICENSE.txt');
  const report=await page.evaluate(async()=>{
    const {load}=await import('./environment.js');
    const {listing}=await import('./lines.js');
    const {phases,explain}=await import('./guide.js');
    const engine=await load();
    const worker=new Worker('./worker.js',{type:'module'});
    const request=data=>new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data:d})=>d.type==='error'?reject(Error(d.why)):resolve(d);
      worker.postMessage(data);
    });
    const {info}=await request({type:'boot'});
    const assert=(test,issue)=>{if(!test)throw Error(issue)};
    const same=(a,b)=>a&&b&&a.length===b.length&&a.every((n,i)=>n===b[i]);
    let seq=0,calls=0,events=0;
    const rows=[],coverage=new Set();
    const names=phases(s=>s);
    for(const [task,cfg] of Object.entries(engine.tasks)){
      const world=await engine.open(task);
      for(const version of cfg.versions){
        const seedSet=[cfg.seeds[0]];
        if(task==='stick-pull'&&version==='expert')seedSet.push(60015,60038,60051);
        if(task==='stick-pull'&&version==='v3')seedSet.push(60047);
        if(task==='box-close'&&version==='expert')seedSet.push(30047);
        for(const seed of seedSet){
          const payload={task,version,seed};
          world.reset(seed,version);
          const {entries}=listing(task,version,info.files);
          const label=task+' '+version+' '+seed;
          for(const r of entries){
            assert(r.snippet&&r.n>0&&r.snippet.indexOf('undefined')<0,'Missing statement '+label);
            for(const t of [(a,b)=>a,(a,b)=>b])assert(explain(t,r,task).every(Boolean),'Missing guide '+label);
          }
          let reply=await request({type:'start',seq:++seq,payload,count:640});
          let turn=0,stop=0,frame,parts,result,n=0,source=0,total=0;
          const markers=['read','command','target','jaws','physics','observe','grade'];
          const owners=new Set();
          while(true){
            assert(reply.type==='batch'&&reply.seq===seq&&reply.batch.length,'Empty worker batch '+label);
            for(const e of reply.batch){
              events++;total++;calls+=e.calls.length;
              const r=entries[e.pos-1];
              assert(r&&r.marker===e.marker,'Line mismatch '+label);
              assert(e.owner&&e.owner.startsWith('tick'),'Missing call path '+label);
              if(e.geometry){
                assert(!parts&&total===1,'Duplicate meshes '+label);
                parts=e.geometry.parts;
                assert(parts.length>10&&parts.every(o=>o.type!==7||e.geometry.meshes[o.mesh]),'Missing meshes '+label);
              }
              assert(e.frame.length===parts.length*12&&e.frame.every(Number.isFinite),'Incomplete frame '+label);
              if(e.marker){
                assert(e.marker===markers[stop],'Out-of-order simulation stop '+label);
                stop=(stop+1)%markers.length;
              }else{
                source++;
                owners.add(e.owner);
                coverage.add(r.file+':'+r.n);
                assert(r.file.endsWith('.py')&&e.owner.endsWith('.'+r.func),'Python source path '+label);
              }
              if(e.marker==='read'){
                turn++;n=0;
                assert(same(e.obs,world.obs)&&same(e.v,world.obs),'Observation differs '+label);
                result=world.tick();
              }
              assert(turn===e.cycle,'Wrong cycle '+label);
              if(e.marker==='command'){
                assert(same(e.v,result.action)&&same(e.action,result.action),'Worker action '+label);
                assert(e.stage===result.phase&&names[e.stage],'Missing phase '+label);
              }
              if(e.marker==='physics'){
                n++;
                const d=world.mj.data,draw=world.mj.renderState;
                draw.qpos.set(d.qpos);draw.time=d.time;world.mj.mj_fwdPosition();
                for(const [j,p] of parts.entries()){
                  for(let k=0;k<3;k++)assert(e.frame[j*12+k]===Math.fround(draw.geom_xpos[p.i*3+k]),'Mesh position '+label);
                  for(let k=0;k<9;k++)assert(e.frame[j*12+3+k]===Math.fround(draw.geom_xmat[p.i*9+k]),'Mesh rotation '+label);
                }
              }else if(frame)assert(same(e.frame,frame),'Pose advanced outside physics '+label);
              frame=e.frame;
              if(e.marker==='observe')assert(same(e.v,world.obs)&&same(e.obs,world.obs),'Post-step observation '+label);
              if(e.cycleEnd){
                assert(e.marker==='grade'&&n===1&&e.score.turn===turn,'Missing physics '+label);
                for(const k of ['pass','error','first','streak'])assert(e.score[k]===result[k]&&e.v[k]===result[k],'Grade mismatch '+label);
              }else assert((e.score?.turn||0)===turn-1,'Future data in trace '+label);
              assert(e.last===(turn===500&&e.cycleEnd),'End flag '+label);
            }
            if(reply.batch.at(-1).last)break;
            reply=await request({type:'next',seq,count:640});
          }
          assert(turn===500&&source>=turn&&owners.size>1,'Incomplete trial '+label);
          rows.push({...payload,events:total,paths:owners.size,first:result.first,final:result.pass,last50:result.streak>=50});
        }
      }
    }
    worker.terminate();
    return {runs:seq,decisions:seq*500,events,callRecords:calls,sourceStatements:coverage.size,rows};
  });
  console.log(JSON.stringify({browser:browser.version(),...report,rows:undefined}));
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({browser:browser.version(),...report},null,2)+'\n');
}finally{await browser.close()}
