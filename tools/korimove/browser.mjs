// Execute the real stepper in headless Chromium. No native trace enters
// Chromium. Only the panel, mode and reset seed cross the test boundary.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [directory,limit='40',which='all',only='all']=process.argv.slice(2);
if(!directory)throw Error('browser.mjs private-output [limit] [swim|quad] [mode]');
const root=new URL(process.env.SITE||'http://127.0.0.1:4348/');
const base=new URL('lab/',root).href;
const target=path.resolve(directory);
fs.mkdirSync(target,{recursive:true});
const launch={headless:true,args:['--renderer-process-limit=1','--num-raster-threads=1']};
if(process.env.HP_BROWSER)launch.channel=process.env.HP_BROWSER;
const browser=await chromium.launch(launch);
const log=path.join(target,'browser.jsonl');
fs.writeFileSync(log,'');
try{
  for(const kind of ['quad','swim']){
    if(which!=='all'&&which!==kind)continue;
    const page=await browser.newPage();
    await page.route('**/favicon.ico',r=>r.fulfill({status:204}));
    page.on('pageerror',e=>console.error(e.stack));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,400))});
    await page.goto(new URL('korimove/policy.py.txt',base).href);
    const [panels,version]=await page.evaluate(async ({base,kind})=>{
      const [{Runner},{assets},{load},{default:init},r]=await Promise.all([
        import(base+'runner.js'),import(base+'korimove/assets.js'),
        import(base+'korimove/index.js'),import(base+'vendor/mj42/init.js'),
        fetch(base+'vendor/mj42/mujoco.bin')
      ]);
      const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const mj=await init({wasmBinary});
      const dog=kind==='quad',data=new Float64Array((dog?41:13)*1000);
      const gyro=new Float64Array(dog?2000:0);
      let pos=0;
      const options={scene:'kori-'+kind,verify:true,record(row,rates){
        if(dog)gyro.set(rates,pos/41*2);
        if(row.length!==(dog?41:13))throw Error('Column count');
        data.set(row,pos);pos+=row.length;
      }};
      const task=await load({mj,options});
      const runner=new Runner(task);
      globalThis.execute=({seed,mode})=>{
        const check=(ok,msg)=>{if(!ok)throw Error(msg)};
        const startTime=performance.now();
        runner.clear();
        task.reset(seed,mode);pos=0;
        const start=dog?[...task.data.qpos]:[...task.data.qpos,...task.data.qvel];
        let decisions=0,steps=0,overrides=0,calls=0,lineHits=0;
        const visited=new Set(),paths=new Set(),example=[];
        while(!runner.done){
          const before=task.data.time;
          while(runner.next()){
            const op=runner.ops.at(-1);
            visited.add(op.line);lineHits++;
            for(const c of op.calls??[]){paths.add(c.path);calls+=c.n}
            if(!steps)example.push({line:task.lines[op.line],owner:op.owner,calls:op.calls});
          }
          check(Math.abs(task.data.time-before-task.dt)<1e-10,'Unexpected time step');
          const seq=runner.ops.map(x=>task.lines[x.line].trim());
          const decided=!dog||steps%2===0;
          const called=runner.ops.flatMap(x=>x.calls??[]).filter(c=>c.path==='tick › decision › '+(dog?'RestartJam.action':'action'));
          check(called.length===(decided?1:0)&&(!decided||called[0].n===1),'Wrong Python call count');
          check(runner.ops.filter(x=>x.owner.includes('.action')||x.owner.endsWith('› action')).length>0===decided,'Missing Python frame');
          const returned=seq.includes(dog?'a = agent.action(ts.observation)':'a = action(obs, t)');
          check(decided===returned,'Incorrect decision gate');
          if(decided)decisions++;
          check(seq.includes('return command')===(dog&&decided&&steps>=500&&steps<540),'Wrong override');
          if(seq.includes('return command'))overrides++;
          if(dog&&!decided)check(!runner.ops.flatMap(x=>x.calls??[]).some(c=>c.path.includes('.action')),'Call on hold');
          steps++;
        }
        check(pos===data.length&&steps===1000,'Incomplete run');
        check(decisions===(dog?500:1000)&&overrides===(dog?20:0),'Wrong call count');
        check(data.every(Number.isFinite),'Non-finite data');
        return {binary:new Uint8Array(data.buffer).toBase64(),rates:new Uint8Array(gyro.buffer).toBase64(),stats:{...task.result(),start},
          steps,decisions,overrides,calls,lineHits,visited:[...visited],paths:[...paths],
          elapsed:Math.round(performance.now()-startTime),example};
      };
      return [assets.panels,task.versions];
    },{base,kind});
    console.log(kind,version,browser.version());
    const dog=kind==='quad', modes=dog?['continue','recover','ease']:['steer','blind','pulse'];
    let first=true;
    for(const panel of dog?['quad']:['holdout','replication']){
      for(const seed of panels[panel].slice(0,Number(limit))){
        for(const mode of modes){
          if(only!=='all'&&mode!==only)continue;
          const {binary,rates,example,...row}=await page.evaluate(pair=>globalThis.execute(pair),{seed,mode});
          if(first){
            fs.writeFileSync(path.join(target,kind+'-trace.json'),JSON.stringify({example,paths:row.paths},null,2));
            first=false;
          }
          const bytes=Buffer.from(binary,'base64');
          assert.equal(bytes.length,8000*(dog?41:13));
          fs.writeFileSync(path.join(target,seed+'-'+mode+'.f64'),bytes);
          if(dog)fs.writeFileSync(path.join(target,seed+'-'+mode+'-rates.f64'),Buffer.from(rates,'base64'));
          fs.appendFileSync(log,JSON.stringify({kind,panel,seed,mode,version,chrome:browser.version(),...row})+'\n');
          console.log(panel,seed,mode,row.stats.score.toFixed(8),row.stats.regain_s??row.stats.max_drift,row.elapsed+'ms');
        }
      }
    }
    await page.close();
  }
}finally{await browser.close()}
