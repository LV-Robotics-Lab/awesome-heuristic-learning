// Compare actual live browser runs with the optional private traces written
// by native.py. Every browser run completes before its baseline is read.
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,folder]=process.argv.slice(2);
const origin=new URL(base);
assert(['localhost','127.0.0.1'].includes(origin.hostname),'Use a local docs server');
const native=(await fs.readFile(path.join(folder,'native.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const cases=[];
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/giuliano/manifest.js',origin).href);
  await page.evaluate(async()=>{
    const [{assets},{controller},{simulation},{Runner}]=await Promise.all([
      import('./world.js'),import('./python.js'),import('./index.js'),import('../runner.js')
    ]);
    const [models,agent]=await Promise.all([assets(),controller()]);
    globalThis.runTrial=async(options,zh)=>{
      const world=await models(options),sim=simulation(world,agent,zh),runner=new Runner(sim);
      const commands=[],calls=new Set(),kinds=new Set(),photos=[];
      const tape=new Float64Array(3800*world.spec.nu);
      const digest=async data=>{
        const hash=await crypto.subtle.digest('SHA-256',data);
        return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
      };
      let physical=0,targets=null;
      let result,checkpoint,previous=null;
      function expect(v,m){if(!v)throw Error(m)}
      for(let i=0;!runner.done&&i<15000;i++){
        if(!runner.next())continue;
        const event=sim.detail().giuliano;
        const name=event.kind,op=runner.ops.at(-1);
        expect(sim.lines[op.line]&&sim.guide.notes[op.line],'Missing trace row');
        expect(event.visits.includes(event.line),'Unexecuted source row '+name+' '+event.line);
        if(name!=='result')expect(!event.result,'Verdict leaked');
        if(name==='result')result=event.result;
        expect(event.at===world.tick,'Simulation time mismatch '+name+' '+event.at+' '+world.tick);
        expect(Math.abs(world.data.time-.01*event.at)<1e-7,'Clock mismatch');
        if(event.pixels){
          expect(name==='rgb'&&event.pixels.length===1320*960*3,'RGB dimension or timing');
          photos.push({tick:event.at,sha256:await digest(event.pixels)});
        }
        if(name==='command'){
          expect(!previous,'Unconsumed command');
          const {targets:requested,segments}=event.command;
          expect(requested.length===16&&segments.length===(options.task==='markers'?2:1),'Motion shape');
          expect(segments.every(([a,k,n])=>a>=0&&a<2&&1<=k&&k<=n),'Interpolation clock');
          previous=world.data.qpos.slice();
          targets=requested;
        }
        if(name==='step'){
          expect(previous!==null&&targets.every((v,i)=>v===world.data.ctrl[i]),'Command handoff');
          commands.push(...world.data.ctrl.slice(0,16));
          previous=targets=null;
        }
        if(['settle','rest','step'].includes(name)){
          expect(physical+1===world.tick,'Unexpected solver advance');
          tape.set(world.data.ctrl,physical*world.spec.nu);
          physical++;
        }else expect(physical===world.tick,'Physics advanced before step');
        if(physical){
          const q=world.field('trace').subarray((physical-1)*world.spec.nq);
          expect(q.every((v,i)=>v===world.data.qpos[i]),'Spectator and audit poses differ');
        }
        if(!checkpoint&&sim.checkpoint())checkpoint={kind:name,tick:event.at};
        for(const {path} of op.calls||[])calls.add(path);
        kinds.add(name);
      }
      expect(runner.done&&result&&checkpoint,'Missing outcome or checkpoint');
      expect(result.seed===world.start.seed,'Loss of seed precision');
      expect(result.commands_sha256===await digest(tape.subarray(0,physical*world.spec.nu)),
        'WASM and Python control tapes differ');
      expect(result.robot_sha256===await digest(Float64Array.from(commands)),'Incorrect robot tape');
      expect(JSON.stringify(result.observations)===JSON.stringify(photos),'Preview differs from Python');
      expect(calls.has('tick › trial › play › mask › cv2.findNonZero')&&
        calls.has('tick › trial › tick › Audit.record')&&calls.has('tick › trial › Audit.judge'),'Missing calls');
      expect(kinds.has('pick')&&kinds.has('put')&&kinds.has('rest'),'Missing command phases');
      expect(result.ticks===world.tick&&result.ticks-commands.length/16>=140,'Clock phases');
      globalThis.live={q:world.field('trace'),contact:world.field('contacts'),
        forces:world.field('loads'),commands:Float64Array.from(commands)};
      return {result,checkpoint};
    };
    globalThis.compare=async()=>{
      const diffs={};
      for(const [key,v] of Object.entries(live)){
        const raw=await (await fetch('/__native__/'+key)).arrayBuffer();
        const expected=new v.constructor(raw);
        const n=Math.min(v.length,expected.length);
        let changed=0,max=0;
        const scales={metres:0,radians:0};
        for(let i=0;i<n;i++){
          const d=Math.abs(v[i]-expected[i]);
          if(!Number.isFinite(d))throw Error('Non-finite '+key);
          if(d>max)max=d;
          if(key==='commands'){
            const j=i%8,k=(j>=3&&j<=5)?'radians':'metres';
            if(d>scales[k])scales[k]=d;
          }
          if(d)changed++;
        }
        diffs[key]={max_abs:max,changed};
        if(v.length!==expected.length)diffs[key].lengths=[v.length,expected.length];
        if(key==='commands')diffs[key].by_unit=scales;
      }
      globalThis.live=null;
      return diffs;
    };
  });
  let current;
  await page.route('**/__native__/*',async route=>{
    const key=new URL(route.request().url()).pathname.split('/').at(-1);
    assert(current&&['q','commands','contact','forces'].includes(key));
    await route.fulfill({path:path.resolve(folder,current+'.'+key),contentType:'application/octet-stream'});
  });
  for(const {layout,result:ref} of native){
    const options={task:ref.task,shift:Number(ref.condition==='shift'),layout};
    const {result,checkpoint}=await page.evaluate(
      ([o,zh])=>runTrial(o,zh),[options,cases.length%2===1]);
    assert.equal(result.seed,ref.seed);
    current=result.seed;
    const diffs=await page.evaluate(()=>compare());
    current=null;
    const same=k=>JSON.stringify(result[k])===JSON.stringify(ref[k]);
    const frames=result.observations.filter((v,i)=>v.sha256===ref.observations[i]?.sha256&&v.tick===ref.observations[i]?.tick).length;
    const start=Math.max(...Object.entries(ref.initial).flatMap(([k,a])=>a.map((v,i)=>Math.abs(v-result.initial[k][i]))));
    assert(start<1e-14&&result.side===ref.side,'Incorrect starting pose');
    const row={...options,seed:result.seed,ticks:result.ticks,passed:result.passed,
      exposure:result.observations.map(({tick,sha256})=>[tick,sha256]),
      commands:result.commands_sha256,robot:result.robot_sha256,
      errors:result.failures,matching_outcome:same('passed'),matching_ticks:same('ticks'),
      matching_commands:same('commands_sha256'),matching_robot:same('robot_sha256'),
      start_max_abs:start,frames:result.observations.length,matching_frames:frames,checkpoint,diffs};
    cases.push(row);
    console.log(ref.task,options.shift,layout,result.passed,frames+'/'+row.frames,diffs.commands.max_abs);
  }
  const sum=f=>cases.reduce((a,b)=>a+Number(f(b)),0);
  const totals={tested:cases.length,passed:sum(x=>x.passed),matching_outcome:sum(x=>x.matching_outcome),
    matching_ticks:sum(x=>x.matching_ticks),frames:sum(x=>x.frames),matching_frames:sum(x=>x.matching_frames),
    matching_commands:sum(x=>x.matching_commands),matching_robot:sum(x=>x.matching_robot),
    matching_contact:sum(x=>!x.diffs.contact.lengths&&x.diffs.contact.changed===0),
    max_command_m:Math.max(...cases.map(x=>x.diffs.commands.by_unit.metres)),
    max_command_rad:Math.max(...cases.map(x=>x.diffs.commands.by_unit.radians))};
  console.log(totals);
  const report={chrome:browser.version(),totals,cases};
  await fs.writeFile(path.join(folder,'browser-check.json'),JSON.stringify(report,null,2)+'\n');
  assert.equal(totals.matching_outcome,cases.length,'Different verdicts. Inspect browser-check.json.');
}finally{await browser.close()}
