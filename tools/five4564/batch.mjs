// Run the actual controller and scoring driver in a single Chrome tab. No
// desired actions, scores or recorded trajectories enter the browser.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {appendFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
const {chromium}=createRequire(import.meta.url)('playwright');
const [folder,mode='examples',base='http://127.0.0.1:4385/']=process.argv.slice(2);
assert(folder&&['examples','sample','full'].includes(mode),'Provide output folder and examples, sample or full');
const dir=resolve(folder),path=resolve(dir,'browser.jsonl');
mkdirSync(dir,{recursive:true});
const seen=new Set(),key=({task,condition,layout})=>task+'-'+condition+'-'+layout;
if(existsSync(path))for(const line of readFileSync(path,'utf8').trim().split('\n').filter(Boolean)){
  const id=key(JSON.parse(line));
  assert(!seen.has(id),'Duplicate '+id);
  seen.add(id);
}
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-timer-throttling',
        '--disable-renderer-backgrounding']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.on('pageerror',console.error);
  const url=new URL('five4564-test.html',base).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>PiPER checks</title>'}));
  await page.goto(url);
  const {versions}=await page.evaluate(async()=>{
    const [{default:init},{verified},{controller,simulation,workcell},{Runner},{default:plan}]=await Promise.all([
      import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/five4564/index.js'),
      import('./lab/runner.js'),import('./lab/five4564/manifest.js')
    ]);
    const r=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
    const [mj,policy]=await Promise.all([init({wasmBinary}),controller()]);
    const versions={...policy.versions,mujoco:mj.mj_versionString(),files:plan.files,commit:plan.commit,policy:plan.policy,source:plan.source};
    function require(test,msg){if(!test)throw Error(msg)}
    require(versions.mujoco==='4.2.0'&&new TextEncoder().encode(policy.raw).length===10333,'Runtime mismatch');
    window.trial=async({task,condition,layout,capture,audit})=>{
      const scene=await workcell({task,condition,layout}),app=simulation(mj,en=>en,scene,policy,null);
      const {data:d,model:m,lines}=app;
      const driver=new Runner(app),n=scene.goals.length;
      const size=m.nq+m.nv+12*n+14,buffer=capture?new Float64Array(20000*size):null;
      const phases=[],calls={},rows={},source=new Set(),suspensions=new Set();
      const qpos=d.qpos.slice(),ctrl=d.ctrl.slice(),raw=policy.raw.split('\n');
      const write=lines.indexOf('d.ctrl[:] = command'),physics=lines.indexOf('mj_step(m, d)');
      const score=lines.indexOf('result = evaluate_trial()');
      let geom=0,steps=0,commands=0,ops=0,checkpoint=null,started=performance.now();
      function same(a,b,name){
        for(let j=0;j<a.length;j++)if(a[j]!==b[j])throw Error(name+' changed off its own row');
      }
      try{
        require(!app.detail().score&&!app.checkpoint()&&d.time===0,'Premature result');
        while(!driver.done){
          require(steps<20000,'Trial did not stop');
          if(buffer){
            let offset=steps*size;
            for(const a of [d.qpos,d.qvel,d.xpos.subarray(57,57+3*n),d.xmat.subarray(171,171+9*n)]){
              buffer.set(a,offset);offset+=a.length;
            }
          }
          while(driver.next()){
            ops++;
            const {owner,line,calls:list}=driver.ops.at(-1);
            if(line===write){
              commands++;
              if(buffer)buffer.set(d.ctrl,(steps+1)*size-14);
            }
            if(line===physics)geom++;
            if(!audit)continue;
            const snapshot=app.detail(),a=snapshot.five4564;
            rows[lines[line]]=(rows[lines[line]]||0)+1;
            if(!checkpoint&&app.checkpoint())checkpoint={step:steps,at:a.at.line,...a.decision};
            if(line===write){
              ctrl.set(d.ctrl);
              const last=phases.at(-1);
              if(last?.phase!==snapshot.phase||last?.item!==snapshot.item){
                phases.push({step:steps,seconds:Math.round(steps*2)/1000,phase:snapshot.phase,item:snapshot.item});
              }
            }else same(ctrl,d.ctrl,'Command');
            if(line===physics)qpos.set(d.qpos);else same(qpos,d.qpos,'Pose');
            require(Math.abs(geom*.002-d.time)<1e-8,'Wrong physics clock');
            require(!snapshot.score?.passed||line===score,'Early verdict');
            for(const {path,n} of list||[])calls[path]=(calls[path]||0)+n;
            if(line===physics)require(list?.some(c=>c.path==='tick › mj_step'),'Missing physics call');
            if(line===write)require(list?.some(c=>c.path==='tick › ctrl.set'),'Missing command call');
            if(a.at){
              const at=a.at.line;
              require(owner==='tick › Policy.step','Wrong policy owner '+owner);
              require(at>=1&&at<=142,'Invalid source location');
              if(a.at.span){
                const [i,j]=a.at.span;
                require(i>=0&&i<j&&j<=raw[at-1].length,'Bad span '+JSON.stringify(a.at));
              }
              if(!a.path.includes(at)){
                // PY_START precedes LINE, resumed yields can stay on one line.
                require([48,96,110,129,117,118,121,123].includes(at),'Unvisited '+JSON.stringify({at,path:a.path}));
                suspensions.add(at);
              }
              if([14,17].includes(at))require(list?.some(c=>c.path.endsWith(' › IK.solve')),'Missing IK call');
              if(at===58)require(lines[line]==='displacement > 0.008','Wrong drift');
              source.add(at);
            }
          }
          steps++;
        }
        const result=app.detail().score;
        require(result&&result.seed===scene.seed,'Missing result');
        require(steps===commands&&steps===geom,'Unequal command and physics counts');
        require(!audit||!result.passed||checkpoint,'No decision reached');
        if(task==='disturb'&&checkpoint)
          require(checkpoint.step>=result.push_step,'Checkpoint before push');
        const report={task,condition,layout,seed:scene.seed,steps,ops,result};
        if(audit)report.trace={checkpoint,phases,calls,rows,source:[...source],suspensions:[...suspensions]};
        if(capture){
          const bytes=new Uint8Array(buffer.buffer,0,steps*size*8);
          window.readout=(offset,count)=>bytes.subarray(offset,offset+count).toBase64();
          report.bytes=bytes.length;
        }
        report.ms=Math.round(performance.now()-started);
        return report;
      }finally{app.destroy()}
    };
    return {versions};
  });
  const meta={...versions,chrome:browser.version()},metaPath=resolve(dir,'versions.json');
  if(existsSync(metaPath))assert.deepEqual(JSON.parse(readFileSync(metaPath)),meta);
  else writeFileSync(metaPath,JSON.stringify(meta,null,2)+'\n');
  console.log(meta);
  const tasks=['disturb','cube','jepa','marker','pods'];
  const queue=[];
  function add(task,condition,layout,audit=false,capture=false){
    const row={task,condition,layout,audit,capture},id=key(row);
    if(!seen.has(id))queue.push(row);
    seen.add(id);
  }
  const modes=['normal','shifted'];
  add('marker','shifted',13,true,true);
  add('disturb','normal',4,true,true);
  add('disturb','normal',2,true,true);
  for(const task of tasks)for(const c of modes)add(task,c,1,true,true);
  if(mode!=='examples')for(let j=1;j<=100;j+=10)for(const task of tasks)for(const c of modes)add(task,c,j,true);
  if(mode==='full')for(let j=1;j<=100;j++)for(const task of tasks)for(const c of modes)add(task,c,j);
  const start=Date.now();
  for(const [i,opt] of queue.entries()){
    const pause=process.env.PAUSE_FILE;
    if(pause&&existsSync(pause)){
      console.log('Paused after '+i);
      while(existsSync(pause))await new Promise(r=>setTimeout(r,500));
      console.log('Continuing');
    }
    const result=await page.evaluate(o=>window.trial(o),opt);
    assert.equal(key(result),key(opt));
    if(opt.capture){
      // Concatenated gzip members keep each capture chunk bounded on disk.
      const file=resolve(dir,key(result)+'.f64.gz');
      const chunk=256*1024;
      writeFileSync(file,'');
      for(let offset=0;offset<result.bytes;offset+=chunk){
        const b64=await page.evaluate(([x,n])=>window.readout(x,n),[offset,chunk]);
        appendFileSync(file,gzipSync(Buffer.from(b64,'base64'),{level:1}));
      }
    }
    appendFileSync(path,JSON.stringify(result)+'\n');
    if(opt.audit||!result.result.passed||(i+1)%20===0)
      console.log(i+1,queue.length,key(result),result.steps,result.result.passed,result.ms,
        'elapsed',Math.round((Date.now()-start)/1000));
  }
}finally{await browser.close()}
