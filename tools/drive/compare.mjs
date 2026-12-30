// Run the real gallery Runner. Only seed numbers cross into the page. Fetch
// each native recording in Node after the independent browser run finishes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const input=process.argv[2];
if(!input)throw Error('Pass the reference directory produced by native.py.');
const seeds=process.argv.slice(3).map(Number);
if(!seeds.length)seeds.push(...Array.from({length:16},(_,i)=>i),...Array.from({length:100},(_,i)=>1000+i));
assert.equal(new Set(seeds).size,seeds.length);
const profile=JSON.parse(await readFile(join(input,'version.json')));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const rows=[];
const counts={};
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const url=new URL('drive-check.html',site).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Driving test</title>'}));
  await page.goto(url);
  const commit=await page.evaluate(async()=>{
    const {Runner}=await import('./lab/runner.js');
    const {release}=await import('./lab/drive/source.js');
    const {kernels}=await import('./lab/drive/car.js');
    const {experiment,display,scripts,split}=await import('./lab/drive/engine.js');
    const [api,files]=await Promise.all([kernels(),scripts()]);
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      x=>x.toString(16).padStart(2,'0')).join('');
    const check=(x,why)=>{if(!x)throw Error(why)};
    const names={bands:'segments',choice:'prefer',steer:'clamp',forces:'Box2D.motor',world:'Box2D.Step',camera:'capture'};
    const owners={policy:'tick › policy',trace:'tick › policy › trace',steer:'tick › policy › steer',
      recover:'tick › policy › recover',step:'tick › step',integrate:'tick › step › integrate',
      tire:'tick › step › integrate › tire'};
    window.run=async seed=>{
      const task=experiment(api,files,{seed}),runner=new Runner(task),s=task.state;
      const pose=new Float32Array(1001*48),actions=new Uint8Array(1000*84),samples=new Uint8Array(1000*912);
      const view=new DataView(actions.buffer);
      const counts=Object.fromEntries(task.rows.map(r=>[r.key,0]));
      const lines=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.split('\n')]));
      for(const row of task.rows){
        const text=lines[row.file][row.line-1].trimStart();
        check(text.startsWith(row.code)&&text.includes("yield event('"+row.key+"',"),'source mismatch');
      }
      let total=0,helpers=0,splitFrames=0,disconnected=0,braking=0,firstSplit=null,firstBrake=null;
      pose.set(s.state,0);
      while(!runner.done){
        const t=s.t;
        samples.set(s.observation,t*912);
        let tire=0,moved=0,read=0;
        while(runner.next()){
          const op=runner.ops.at(-1),row=task.rows[op.line],live=task.live,key=live.key;
          total++;counts[key]++;
          check(op.line===live.line&&row.key===key&&op.value===live.value,'active line');
          check(live.line===task.at.get(key)&&task.turn===runner.sequence&&task.action.t===t,'clock');
          check(op.owner===owners[row.fn],'owner '+op.owner+' / '+row.fn);
          if(key==='row'||counts[key]<5)check(display(live.raw)===op.value,'value mismatch');
          if(names[key]){
            check(op.calls?.length===1&&op.calls[0].path===op.owner+' › '+names[key]&&op.calls[0].n===1,'helper '+key);
          }
          if(key==='near'){
            const n=task.action.rows.at(-1).bands.length;
            check((op.calls?.[0].n||0)===n,'band visits');
          }
          if(op.calls)for(const call of op.calls)helpers+=call.n;
          if(key==='forces')check(live.raw[0]===tire++,'wheel order');
          if(key==='world')check(++moved===1&&live.raw.every((v,j)=>s.state[j]===v),'world alignment');
          if(key==='read')read++;
          if(key==='center'&&split(task.action.rows.at(-1))&&firstSplit===null)firstSplit=t;
        }
        check(tire===4&&moved===1&&task.live.key==='return'&&s.t===t+1,'partial tick');
        const a=task.action;
        check(read===Number(t>=32)&&!!a.pixels===(t>=32),'warm-up input');
        if(a.pixels)check(a.pixels.every((e,j)=>e===samples[t*912+j]),'policy observation changed');
        if(a.rows.some(split))splitFrames++;
        if(t>=32&&!a.path.length)disconnected++;
        if(s.command[2]>0){braking++;firstBrake??=t}
        pose.set(s.state,(t+1)*48);
        s.command.forEach((v,j)=>view.setFloat32(t*84+j*4,v,true));
        [...s.memory,...s.wheels.map(w=>w.omega),s.reward].forEach((v,j)=>view.setFloat64(t*84+12+j*8,v,true));
        check(s.command.every((x,i)=>x===Math.fround(a.control[i])),'policy command');
      }
      check(s.done&&runner.count===s.t,'terminal alignment');
      const parts={pose:pose.subarray(0,48*(s.t+1)),actions:actions.subarray(0,s.t*84),samples:samples.subarray(0,s.t*912)};
      window.packet=(name,offset,n)=>Array.from(new Uint8Array(parts[name].buffer,offset,n));
      const record={seed,steps:s.t,score:s.score,tiles:s.map.n,covered:s.seen,term:s.beyond||s.lap,trunc:s.timeout,
        splitFrames,firstSplit,firstBrake,braking,disconnected,ops:total,helpers,counts};
      for(const [name,data] of Object.entries(parts))record[name]=await digest(data);
      task.destroy();
      return record;
    };
    return release.commit;
  });
  assert.equal(commit,profile.commit);
  profile.chrome=browser.version();
  for(const seed of seeds){
    const r=await page.evaluate(n=>window.run(n),seed);
    assert.deepEqual(errors,[]);
    const bytes=gunzipSync(await readFile(join(input,seed+'.gz'))),cut=bytes.indexOf(10);
    const m=JSON.parse(bytes.subarray(0,cut)),data=bytes.subarray(cut+1);
    for(const field of ['seed','steps','tiles','covered','term','trunc','score']){
      assert.equal(r[field],m[field],seed+' '+field);
    }
    const endPose=(r.steps+1)*192,endActions=endPose+r.steps*84;
    assert.equal(data.length,endActions+r.steps*912);
    const parts={pose:data.subarray(0,endPose),actions:data.subarray(endPose,endActions),samples:data.subarray(endActions)};
    assert.equal(hash(parts.samples),m.sample_sha256);
    for(const [name,native] of Object.entries(parts)){
      if(hash(native)!==r[name]){
        // Diagnostics only. Read the already computed browser result back out.
        for(let offset=0;offset<native.length;offset+=16384){
          const n=Math.min(16384,native.length-offset);
          const observed=await page.evaluate(args=>window.packet(...args),[name,offset,n]);
          const k=observed.findIndex((v,i)=>v!==native[offset+i]);
          if(k!==-1)throw Error([seed,name,'first unequal byte',offset+k,'Chrome',observed[k],'Python',native[offset+k]].join(' '));
        }
        throw Error('Unexpected digest mismatch');
      }
    }
    if(seed>=1000)assert.equal(m.matches_author,true,'published record '+seed);
    for(const [name,n] of Object.entries(r.counts))counts[name]=(counts[name]||0)+n;
    rows.push({seed,set:seed<1000?'dev':'held_out',steps:r.steps,tiles:r.tiles,visited:r.covered,
      terminated:r.term,truncated:r.trunc,native_return:m.score,browser_return:r.score,
      author_steps_and_return_6dp:m.matches_author??'',green_samples_equal:r.steps*912,
      float32_state_values_equal:48*(r.steps+1),action_vectors_equal:r.steps,policy_memory_values_equal:r.steps*4,
      wheel_spin_values_equal:r.steps*4,rewards_equal:r.steps,first_split_t:r.firstSplit,split_frames:r.splitFrames,
      first_brake_t:r.firstBrake,braking_frames:r.braking,no_road_frames:r.disconnected,operations:r.ops,helpers:r.helpers});
    console.log(seed,r.steps,r.score,r.firstSplit,r.firstBrake,r.ops);
  }
}finally{await browser.close()}
function aggregate(set){
  const records=rows.filter(row=>row.set===set);
  if(!records.length)return;
  const sum=k=>records.reduce((s,r)=>s+r[k],0);
  const scores=records.map(r=>r.browser_return),n=records.length;
  const mean=sum('browser_return')/n;
  return {seeds:n,steps:sum('steps'),mean,standard_error:n>1?Math.sqrt(scores.reduce((s,r)=>s+(r-mean)**2,0)/(n*(n-1))):null,
    minimum:Math.min(...scores),maximum:Math.max(...scores),at_least_900:scores.filter(x=>x>=900).length,
    terminated:sum('terminated'),truncated:sum('truncated'),author_matches:set==='held_out'?sum('author_steps_and_return_6dp'):null,
    ...Object.fromEntries(Object.keys(records[0]).filter(k=>k.endsWith('_equal')).map(k=>[k,sum(k)])),
    operations:sum('operations'),helpers:sum('helpers')};
}
const summary={profile,dev:aggregate('dev'),held_out:aggregate('held_out'),operation_counts:counts};
console.log(JSON.stringify(summary,null,2));
if(process.env.OUT){
  const dir=resolve(process.env.OUT);
  await mkdir(dir,{recursive:true});
  const header=Object.keys(rows[0]);
  const csv=[header,...rows.map(r=>header.map(k=>r[k]))].map(row=>row.join(',')).join('\n')+'\n';
  await writeFile(join(dir,'results.csv'),csv);
  await writeFile(join(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n');
}
