// Check the unmodified site worker against a second, independent simulation.
// The reference runs each generator directly, without Runner or a wall clock.
// Three's renderer callback exposes only matrices that were actually drawn.
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4348/');
const filter=new RegExp(process.env.HP_CASE||'.');
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
const errors=[];
const page=await browser.newPage({viewport:{width:920,height:700},reducedMotion:'reduce'});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const url=new URL('lab-controller-sync.html',base);
await page.route(url.href,r=>r.fulfill({status:200,contentType:'text/html',body:
  '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="./style.css">'+
  '<link rel="stylesheet" href="./lab/lab.css"><link rel="stylesheet" href="./lab/trace.css">'+
  '<style>main{width:900px;margin:auto}.bench{--stage:300px}</style><main></main>'}));
const report={browser:browser.version(),runs:[]};
try{
  await page.goto(url.href);
  const tests=await page.evaluate(async()=>{
    const {tableOptions}=await import('./lab/fivedemos/controls.js');
    const {copulaOptions}=await import('./lab/copula/menu.js');
    const wuji=['clock','pinky','lite','paced'].map(wuji=>({id:'wuji',name:'wuji-'+wuji,options:{wuji}}));
    const pen=['standard','wide','adjusted'].map(grip=>({id:'pen',name:'pen-'+grip,options:{grip},seed:845230}));
    const ball=[['comma',10],['dot',10],['comma',20]].map(([thumb,duration])=>({
      id:'ball',name:'ball-'+thumb+duration,options:{thumb,duration}}));
    const copula=['cube','cube&revision=fixed','cube&revision=measured','jepa','disturb','disturb&layout=2917267018619208','marker','pods',
      'pods&layout=4872946492012544','cube&offset=5,6'].map(s=>({id:'jepa-copula',name:'copula-'+s,
        options:copulaOptions(new URLSearchParams('task='+s))}));
    const table=['pods','pods&revision=first','marker','cube','cube&revision=first','jepa',
      'disturb','disturb&revision=clean','disturb&revision=replay'].map(s=>({id:'fivedemos',name:'five-'+s,
        options:tableOptions(new URLSearchParams('task='+s))}));
    const {models}=await import('./lab/envpool/models.js');
    const pool=[...Object.keys(models),'gallop','cpg','staged'].map(key=>({id:'envpool',name:'pool-'+key,
      seed:models[key]?60040000:100,options:{scene:models[key]?key:'cheetah',staged:key==='staged',cpg:key==='cpg'}}));
    const motion=[
      {id:'g1walk',name:'g1walk',options:{}},
      ...['r00','r01','r02','golf'].map(round=>({id:'envpool',name:'flip-'+round,seed:1000,
        options:{scene:'backflip',round,seed:1000}})),
      {id:'ant',name:'ant-mpc',seed:1,options:{scene:'ant'}},
      ...[1,10].map(trial=>({id:'ant',name:'ant-gait-'+trial,seed:1,options:{scene:'gait',trial}}))];
    return [...motion,...pool,...wuji,...copula,...table,...ball,...pen,
      {id:'pen',name:'pen-fixed',options:{grip:'standard'},fixed:36,seed:845230}];
  });
  await page.evaluate(async()=>{
    const [{studio},{CallLog},{tracePanel},T]=await Promise.all([
      import('./lab/studio.js'),import('./lab/calls.js'),import('./lab/trace-panel.js'),
      import('./lab/vendor/three.module.min.js')
    ]);
    let drawnScene=null,draws=0;
    const onAfterRender=T.Scene.prototype.onAfterRender;
    T.Scene.prototype.onAfterRender=function(...args){
      onAfterRender?.call(this,...args);
      if(args[0]?.domElement?.classList.contains('robot-view')){drawnScene=this;draws++}
    };
    let tableMJ,antMJ;
    async function mj315(){
      if(antMJ)return antMJ;
      const [{default:load},r]=await Promise.all([
        import('./lab/vendor/mujoco.js'),fetch('./lab/vendor/mujoco.bin')]);
      const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return antMJ=await load({wasmBinary});
    }
    async function mj42(){
      if(tableMJ)return tableMJ;
      const [{default:load},r]=await Promise.all([
        import('./lab/vendor/mj42/init.js'),fetch('./lab/vendor/mj42/mujoco.bin')]);
      const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      return tableMJ=await load({wasmBinary});
    }
    const q=s=>document.querySelector(s);
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const eq=(a,b,key)=>{
      if(!same(a,b))throw Error(key+' '+JSON.stringify(a).slice(0,430)+' ≠ '+JSON.stringify(b).slice(0,430));
    };
    const check=(v,msg)=>{if(!v)throw Error(msg)};
    function sameArray(a,b,what){
      eq(a.length,b.length,what+' length');
      for(let i=0;i<a.length;i++)if(a[i]!==b[i])throw Error(what+'['+i+'] '+a[i]+' ≠ '+b[i]);
    }
    async function start({name,id,seed,fixed=null,options}){
      const table=id==='fivedemos',copula=id==='jepa-copula';
      const mod=await import('./lab/'+(copula?'copula':id)+'/index.js');
      const ant=id==='ant',mpc=ant&&options.scene==='ant',flip=options.scene==='backflip';
      const pool=id==='envpool'&&!flip,cheetah=pool&&options.scene==='cheetah';
      let mj=table||copula?await mj42():ant||cheetah?await mj315():null;
      const task=await mod.load({id,mj,seed,options,signal:new AbortController().signal,zh:false});
      mj=task.mj||mj;
      const {model:m,data:d}=task,dt=task.dt??m.opt.timestep,physical=m.opt.timestep;
      const draw=mj.renderState??new mj.MjData(m);
      if(id==='pen'){task.fixPhase(fixed);task.reset(seed)}
      if(ant||id==='envpool')task.reset(seed);
      const worker=new Worker('./lab/worker.js',{type:'module'});
      const ask=(action,props={})=>new Promise((ok,bad)=>{
        worker.onmessage=({data})=>data.error?bad(Error(data.error)):ok(data);
        worker.onerror=e=>bad(Error(e.message));
        worker.postMessage({action,id,seed,fixed,options,thumb:options.thumb,duration:options.duration,...props});
      });
      const initial=await ask('start',{zh:false});
      eq(initial.lines,task.lines,'original statements');
      eq(initial.raw,task.raw,'original source');
      q('main').innerHTML='<div class="bench"><div class="stage"><div class="stage-head"></div><div class="viewport"></div><div class="measure"></div></div>'+
        '<div class="editor"><div></div><div class="scrollcode"><div class="listing"></div></div><div></div></div></div>';
      const list=q('.listing');
      const rows=initial.lines.map((text,i)=>{
        const el=document.createElement('div');
        el.innerHTML='<button class="statement"><b>'+(i+1)+'</b><code></code></button>';
        el.querySelector('code').textContent=text;
        list.append(el);return el;
      });
      const panel=tracePanel(q('.scrollcode'),a=>a,()=>{});
      const stage=studio(q('.viewport'),id,initial);
      await stage.ready;
      let seq,complete,it,line,ops,visited,values,done;
      const log=new CallLog();
      let last,current,frames=0,matrices=0,checkedOps=0,steps=0,first='';
      const seen=new Set(),paths=new Set(),types=new Map();
      let branch={};
      function clear(){
        seq=0;complete=done=false;it=null;line=-1;ops=[];visited=[];values=[];
      }
      const bump=(map,key,n=1)=>map.set(key,n+(map.get(key)||0));
      function next(){
        if(done)return false;
        it??=task.tick();
        const t=d.time;
        const r=log.next(it);
        if(r.done){
          check(Math.abs(d.time-t)<1e-11,'physics changed without any trace event');
          it=null;complete=true;done=!!r.value;
          return false;
        }
        if(!seq||complete){seq++;ops=[];complete=false}
        const e=r.value;
        line=e.line;
        const value=String(e.value??'');
        const op=log.emit(line,value);
        ops.push(op);values[line]=value;visited[line]=seq;
        seen.add(line);bump(types,line);checkedOps++;
        let n=0;
        for(const call of op.calls??[]){
          paths.add(call.path);

          if((ant||cheetah)&&/ › (d|data)\.step$/.test(call.path))n+=5*call.n;
          if(mpc&&call.path.endsWith('rollout › mj.mj_step')){
            eq(call.n,50,'scratch physics steps');
            check([2,5].includes(line),'rollout on wrong line');
            branch.rollouts=(branch.rollouts||0)+1;
          }else if(/(?: › |\.)mj_step$/.test(call.path))n+=call.n;
        }
        check(Math.abs((d.time-t)-n*physical)<1e-10,
          'Line '+(line+1)+' advances '+(d.time-t)+' s but lists '+n+' MuJoCo steps');
        if(mpc){
          const evaluated=task.detail().ant.evaluated;
          if(line===0)eq(evaluated,0,'fresh candidate list');
          if(line===2)eq(evaluated,1,'warm start');
          if(line===5)eq(evaluated,1+Number(e.value.match(/^#(\d+)/)[1]),'completed evaluations');
          if(line===8)eq(evaluated,96,'full planning horizon');
          if(line===9)eq(evaluated,null,'evaluation finished');
        }
        if(flip){
          const status=task.metrics();
          if(line===rows.length-2){
            eq(n,4,'four physical frames');
            eq(status.calls,16,'RK4 contacts');
          }
          if(task.pulse()!=null)branch.pulse??=task.pulse();
        }
        if(id==='ball'&&line===5){
          const wave=task.waveState();
          sameArray(wave.ctrl,d.ctrl,'wave reads written controls');
          check(Math.abs(wave.angle-8*d.time)<1e-10,'Revo3 wave timing');
        }
        if(id==='pen'&&line===(fixed===null?8:6)){
          const pose=task.poseIndex();
          for(let j=0;j<22;j++)eq(d.ctrl[2*j],task.weights[8*j+pose]*.014,'pen decoder');
        }
        if(id==='wuji'&&line===task.lines.length-3){
          const {pose}=task.detail(),balls=['pinky','clock'].includes(options.wuji);
          const raw=task.raw.match(/b"([^"]+)"/)[1];
          for(let j=0;j<20;j++)eq(d.ctrl[j],(raw.charCodeAt((balls?4:6)*j+pose)-(balls?76:58))*.04,'Wuji decoder');
        }
        if(id==='wuji'&&options.wuji==='pinky'&&line===1)branch.pinky??={at:d.time,...task.detail().reading};
        if(copula&&task.lines[line].startsWith('if moved:'))branch.recovered??=d.time;
        if(copula&&task.lines[line].startsWith('disturb(')){
          const active=d.xfrc_applied.some(v=>v!==0);
          eq(!!task.detail().push,active,'force status must stop with the applied force');
          if(active)branch.push??=d.time;
        }
        if(table&&options.task==='disturb'&&n>0){
          const active=d.xfrc_applied.some(v=>v!==0);
          eq(!!task.detail().push,active,'paired push status');
          if(active)branch.push??=d.time;
        }
        if(id==='ball'&&line===4)eq(op.calls.at(-1).n,21,'one dot product per actuator');
        if(table&&options.revision==='replay'&&line===0)check(n===0,'tape entry cannot move objects');
        if(table&&options.revision==='replay'&&line===4)check(n===0,'judge cannot move objects');
        if(table&&options.revision==='replay'&&line===3)check(n===2,'settling requires two steps per visit');
        steps+=n;
        return true;
      }
      function step(){
        if(!next()&&!done)next();
      }
      function ticks(n){
        for(let i=0;i<n&&!done;i++)while(next()){}
      }
      function inspect(packet,kind){
        frames++;current=packet;
        eq(packet.time,d.time.toFixed(3)+' s',kind+' simulation time');
        eq(packet.trace.seq,seq,kind+' cycle');
        eq(packet.trace.complete,complete,kind+' completion');
        eq(packet.trace.ops,ops,kind+' calls');
        eq(packet.trace.visited,visited,kind+' visitation');
        eq(packet.values,values,kind+' values');
        eq(packet.line,line,kind+' highlighted line');
        eq(packet.done,done,kind+' stop');
        eq(packet.readout,task.readout(),kind+' readout');
        const detail=task.detail?.()??{};
        for(const [key,want] of Object.entries(detail))eq(packet[key],want,kind+' '+key);
        if(id==='ball')eq(packet.wave,task.waveState(),kind+' control graph');
        if(id==='pen'){
          eq(packet.pose,task.poseIndex(),kind+' pen pose');
          eq(packet.phaseTick,task.startTick(),kind+' pen phase');
          eq(packet.observation,task.getObservation(),kind+' release sensor');
        }
        // Position forward solve in an independent world, from integrated qpos.
        draw.qpos.set(d.qpos);draw.time=d.time;mj.mj_fwdPosition(m,draw);
        const pos=Float32Array.from(copula?draw.xpos:draw.geom_xpos);
        const rot=Float32Array.from(copula?draw.xmat:draw.geom_xmat);
        sameArray(packet.pos,pos,kind+' worker xyz');
        sameArray(packet.rot,rot,kind+' worker rotation');
        if(last&&last.time===packet.time&&kind!=='reset'){
          sameArray(packet.pos,last.pos,kind+' moves before the physics step');
          sameArray(packet.rot,last.rot,kind+' rotates before the physics step');
        }
        const before=draws;
        stage.pose(packet);
        check(draws>before,'No live renderer update');
        const scene=drawnScene,items=scene.children.filter(x=>!x.matrixAutoUpdate&&(copula?x.isGroup:x.isMesh));
        const indexes=copula?Array.from({length:initial.copula.bodies},(_,i)=>i):initial.shapes.map(x=>x.i);
        eq(items.length,indexes.length,'articulated mesh count');
        items.forEach((obj,i)=>{
          const j=indexes[i],a=9*j,b=3*j;
          const expected=[rot[a],rot[a+3],rot[a+6],0,rot[a+1],rot[a+4],rot[a+7],0,
            rot[a+2],rot[a+5],rot[a+8],0,pos[b],pos[b+1],pos[b+2],1];
          sameArray(obj.matrixWorld.elements,expected,kind+' renderer transform #'+j);
          matrices++;
        });
        panel.paint(packet,true,rows,-1);
        const bar=q('.exec-bar');
        eq(+bar.dataset.cycle,seq,'visible cycle');eq(+bar.dataset.operations,ops.length,'visible operations');
        rows.forEach((el,i)=>eq(el.classList.contains('ran'),!!seq&&visited[i]===seq,'visible visitation '+i));
        if(panel.expanded){
          const events=Array.from(q('.exec-list ol').children);
          eq(events.length,ops.length,'visible call count');
          events.forEach((el,i)=>{
            eq(el.querySelector('b').textContent,'L'+(ops[i].line+1),'actual call line');
            eq(el.querySelector('output').textContent,ops[i].value,'actual call value');
          });
        }
        last=packet;
      }
      function pixels(){return q('canvas').toDataURL()}
      async function reset(){
        it?.return?.();clear();
        task.reset(seed);
        inspect(await ask('reset'),'reset');
      }
      async function pause(){
        const held=pixels();
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
        eq(pixels(),held,'paused canvas changed');
        inspect(await ask('pause'),'pause');
        eq(pixels(),held,'pause packet moved scene');
      }
      async function one(keys=null){
        task.drive?.(keys);
        const packet=await ask('step',{keys});
        step();inspect(packet,'single line');
      }
      async function live(n){
        task.drive?.(null);
        check(n>=1&&n<=100,'invalid 1x budget');
        const packet=await ask('advance',{seconds:n*dt+1e-9,mode:'1'});
        ticks(n);inspect(packet,'1x playback');
      }
      async function jump(cycles){
        // Skip intermediate draws only. Both worlds still execute every line.
        while(cycles>0&&!done){
          task.drive?.(null);
          const n=Math.min(90,cycles);
          const packet=await ask('advance',{seconds:n*dt+1e-9,mode:'1'});
          ticks(n);cycles-=n;
          if(cycles<=0||done)inspect(packet,'live branch');
        }
      }
      async function finish(){
        const packet=await ask('finish');
        while(!done)next();
        inspect(packet,'finish');
      }
      clear();
      try{
        inspect(initial,'start');first=pixels();
        q('.exec-button').click();
        check(panel.expanded,'call list did not expand');
        // A single slow step waits 520 ms. Neither the decision nor the
        // physics may run ahead of the requested trace budget.
        inspect(await ask('advance',{seconds:.51,mode:'trace'}),'slow hold');
        const slow=await ask('advance',{seconds:.02,mode:'trace'});
        step();inspect(slow,'slow step');
        await pause();
        await reset();
        const n=id==='wuji'?task.lines.length+(dt>.01?8:0):id==='ball'?7:id==='pen'?task.lines.length:
          pool?task.lines.length:table?(options.revision==='replay'?3:2):task.lines.length-3;
        for(let i=0;i<n;i++)await one();
        if(!table&&d.time===0)await one();
        await pause();
        await live(1);
        await live(mpc||options.staged?1:Math.min(80,Math.ceil(.1/dt)));
        if(table)await jump(340); // let the first physical approach develop
        check(first!==pixels(),'canvas identical after the approach');
        await reset();
        if(pool&&['pole','double'].includes(options.scene)){
          await one();
          task.kick();inspect(await ask('kick'),'queued push');
          eq(current.pool.perturbed,false,'force not yet applied');
          await pause();await live(1);
          eq(current.pool.perturbed,true,'push consumed by solver');
          const pulse=current.trace.ops.flatMap(op=>op.calls||[]).filter(c=>c.path.endsWith('Push'));
          eq(pulse.map(c=>c.path.split(' › ').at(-1)),['applyPush','clearPush'],'push order');
          branch.push=true;
        }
        if(id==='g1walk'){
          await jump(280);
          await one();eq(line,0,'schedule sample');
          await one(['UP']);
          eq(current.drive.manual,false,'schedule already sampled');
          await live(1);
          await one(['UP']);eq(line,0,'manual command');
          eq(current.drive.keys,['UP'],'sampled keyboard command');
          eq(current.drive.V,.52,'forward request');
          await one(['RIGHT']);eq(current.drive.keys,['UP'],'mid-tick input must wait');
          await pause();await live(1);await one();
          eq(current.drive.manual,false,'new automatic tick');
          branch.manual=true;
        }
        if(flip&&options.round!=='r00'){
          await jump(90);
          for(let j=0;j<10;j++)await one();
          eq(current.backflip.pulse,0,'first pulse');
          await pause();
        }
        if(id==='wuji'&&options.wuji==='pinky'){
          await jump(355);
          await one();eq(line,0,'Pinky poll');
          await one();eq(line,1,'Pinky conditional read');
          check(current.trace.ops.at(-1).calls.some(c=>c.path==='tick › p › Pinky.__getitem__ › sample'),'no nested Pinky sample');
          await pause();await one();await live(2);
        }
        if(id==='wuji'&&options.wuji==='clock'){
          await jump(97);await one();
          check(current.values[0].includes('i = 148'),'Clock startup skip');
          await one();await pause();await live(2);
        }
        if(id==='wuji'&&dt>.01){
          const freeze=options.wuji==='paced';
          await jump(freeze?289:5);await one();
          if(freeze)await one();
          const pose=current.pose;
          await pause();await live(3);
          if(freeze)eq(current.pose,pose,'Paced schedule endpoint');
          else eq(pose,1,'Lite pose change');
        }
        if(copula&&options.task==='disturb'){
          const placed=options.seed===2917267018619208;
          await jump(placed?4855:189);await one();
          check(!!current.push&&current.trace.ops.at(-1).calls.some(c=>c.path==='tick › disturb'),'no live force');
          await pause();await one();await live(55);await one();
          eq(current.push,null,'0 N must remove push badge');
          await jump(150);
          eq(current.recovered,!placed,'recovery branch');
        }
        if(copula&&['jepa','pods','marker'].includes(options.task)){
          await jump(options.task==='jepa'?2315:options.task==='pods'?1870:1784);
          await one();await pause();await live(3);
        }
        if(copula&&options.task==='cube'&&options.revision==='center'&&!options.offset){
          await jump(1020);await one();
          eq(current.mask,[3,12],'dual load during the turn');
          const before=pixels();
          const comparison=await ask('compare');
          eq(comparison.comparison.map(r=>r.passed),[false,false,true],'paired comparison');
          inspect(await ask('pause'),'comparison pause');
          eq(pixels(),before,'comparison changed live view');
          await one();await live(1);
        }
        if(table){
          await jump(15);await one();await pause();await live(20);
          await jump(310);await one();await live(10);
        }
        if(id==='pen'||id==='ball'){
          await jump(id==='ball'?26:15);await one();await pause();await live(1);
          if(id==='ball')eq(current.time,'0.054 s','first contact step');
        }
        if(options.staged){
          await one();await pause();await live(1);
          eq(current.pool.moves,1,'one tree search decision');
          eq(current.trace.ops.length,10,'all staged controller visits');
        }else if(mpc){
          // The full native check runs 1000 decisions. Here we compare the
          // actual worker geometry before and after the first live decision.
          for(let i=0;i<9;i++)await one();
          await pause();await live(1);
          eq(current.trace.ops.length,386,'all candidate visits');
          eq(current.ant.count,1,'one committed action');
          eq(branch.rollouts,3*96,'scratch rollouts across resets');
        }else{
          await finish();
          check(current.done,'did not finish');
        }
        if(table&&options.revision==='replay'){
          eq(types.get(3),120,'paired settling visits');
          eq(types.get(4),1,'paired scoring visits');
          check((types.get(0)||0)>0,'replay header never ran');
        }
        if(table&&options.task==='disturb'){
          const clean=options.revision==='clean',replay=options.revision==='replay';
          eq(current.score.ok,!replay,'paired result');
          eq(current.score.moves,clean||replay?33:42,'paired moves');
          eq(current.score.sim_s,clean||replay?13.564:15.56,'paired timing');
          eq(!!branch.push,!clean,'paired switch');
        }
        if(table&&options.task==='pods'){
          if(options.revision==='revised')check(!!current.slides,'missing near-earbud branch');
          else check(!current.slides,'first policy must not slide');
        }
        if(id==='pen'&&fixed!==null)check(!current.observation,'fixed phase read a sensor');
        if(id==='wuji'&&options.wuji==='pinky')check(Math.abs(branch.pinky.at-.71)<1e-10,'Pinky branch time');
        const end={time:current.time,cycles:current.trace.seq,result:current.score?.passed??current.score?.ok??
          current.result?.passed??current.result?.strict??current.result?.success??current.readout.at(-1)?.[1]};
        await reset();
        eq(pixels(),first,'reset frame differs');
        return {name,frames,matrices,checkedOps,steps,branch,dt,physical,seen:seen.size,lines:rows.length,
          paths:Array.from(paths),...end};
      }finally{
        worker.terminate();stage.destroy();
        if(!mj.renderState)draw.delete();
        if(task.destroy)task.destroy();
        else if(task.mj)task.model.delete();
        else{task.data.delete?.();task.model.delete()}
      }
    }
    window.testController=start;
  });
  for(const trial of tests.filter(t=>filter.test(t.name))){
    console.log('Run',trial.name);
    const row=await page.evaluate(t=>window.testController(t),trial);
    console.log('OK',row.name,row.time,row.cycles,row.frames,row.matrices,row.checkedOps,row.result);
    report.runs.push(row);
  }
  assert.ok(report.runs.length);
  assert.deepEqual(errors,[]);
  if(process.env.HP_REPORT)await writeFile(process.env.HP_REPORT,JSON.stringify(report,null,2)+'\n');
  const total=k=>report.runs.reduce((s,r)=>s+r[k],0);
  console.log('Runs',report.runs.length,'checked frames',total('frames'),'matrices',total('matrices'),
    'operator visits',total('checkedOps'),'physics steps incl. resets',total('steps'));
}finally{
  if(errors.length)console.error(errors);
  await browser.close();
}
