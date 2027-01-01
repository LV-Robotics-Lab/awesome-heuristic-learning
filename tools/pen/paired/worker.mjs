// Check the public worker message contract against an independent forward
// kinematics pass at every stop. The worker cannot read the UI benchmarks.
import {launch} from './serve.mjs';
const [folder,subset='']=process.argv.slice(2);
if(!folder)throw Error('node worker.mjs unitree [grip,grip]');
await launch(folder,async(page,origin,chrome)=>{
  const prohibited=[];
  page.context().on('request',r=>{
    if(/\/paired\/(?:pairs\.js|bench\.json|table\.js|menu\.js)/.test(r.url()))prohibited.push(r.url());
  });
  await page.goto(origin+'/empty');
  const report=await page.evaluate(async subset=>{
    const {world,solver}=await import('./lab/vendor/mj315/index.js?v=contacts');
    const {sceneBytes,penAxis}=await import('./lab/pen/index.js');
    const {config,modes}=await import('./lab/pen/paired/options.js');
    const {inputs}=await import('./lab/pen/paired/inputs.js');
    const signal=new AbortController().signal;
    const reports=[],check=(ok,reason)=>{if(!ok)throw Error(reason)};
    async function run(grip,seed){
      const cfg=config(grip);
      const independent=world(await solver(signal),await sceneBytes(signal,cfg.wide));
      const {model,renderState:draw}=independent;
      const worker=new Worker('./lab/worker.js',{type:'module'});
      const send=m=>new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Worker timeout on '+m.action)),120000);
        worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
        worker.onmessage=({data:r})=>{clearTimeout(timer);r.error?reject(Error(r.error)):resolve(r)};
        worker.postMessage(m);
      });
      let maxCenter=0,maxRotation=0,maxAxis=0,frames=0,firstEye,release,source,weights;
      const ops=new Set(),branches={},plan=[];
      async function frame(action,extra={}){
        const r=await send({action,id:'pen',zh:false,seed,options:{grip},...extra});
        const v=r.paired,k=v.key;
        if(action==='start'){
          check(r.camera.falling===48&&r.shapes.some(g=>g.i===48),'Pen geometry');
          release=v.pen;source=r.guide.originals;weights=r.weights;
          check(r.raw===source[r.guide.primary]&&r.source===cfg.source,'Source mismatch');
          check(r.language===(cfg.seven||cfg.base?'Python':'Noesis'),'Language');
        }
        check(v.seed===seed&&v.grip===grip,'Release changed');
        check(v.q.length===22&&v.pen.length===7,'Position dimensions');
        check(r.pos.length===3*model.ngeom&&r.rot.length===9*model.ngeom,'Missing geometry');
        draw.qpos.set(v.q);draw.qpos.set(v.pen,22);draw.time=.005*v.steps;
        independent.mj_fwdPosition(model,draw);
        for(let i=0;i<r.pos.length;i++){
          const x=draw.geom_xpos[i];
          check(r.pos[i]===Math.fround(x),'Position mismatch on '+k);
          maxCenter=Math.max(maxCenter,Math.abs(r.pos[i]-x));
        }
        for(let i=0;i<r.rot.length;i++){
          const x=draw.geom_xmat[i];
          check(r.rot[i]===Math.fround(x),'Orientation mismatch on '+k);
          maxRotation=Math.max(maxRotation,Math.abs(r.rot[i]-x));
        }
        check(v.pen.slice(0,3).every((x,j)=>r.pos[144+j]===Math.fround(x)),'Center mismatch');
        const axis=penAxis(draw.qpos);
        const err=Math.hypot(...axis.map((x,j)=>x+draw.geom_xmat[48*9+3*j+2]));
        maxAxis=Math.max(maxAxis,err);
        check(err<1e-5,'Direction mismatch');
        check(r.time===(v.steps/200).toFixed(3)+' s','Wall clock mismatch');
        if(!v.steps)check(v.pen.every((x,j)=>x===release[j]),'Moving before solver');
        frames++;
        if(k==='ready'){
          check(!v.readings&&!r.observation&&!v.steps&&!v.ready&&!v.score&&!v.actual,'Stale reset');
          return r;
        }
        ops.add(k);
        const op=r.trace.ops.at(-1);
        check(op.line===r.line&&op.value===r.values[r.line],'Stale line '+k);
        if(v.span){
          const [file,from,to]=v.span;
          check(source[file].split('\n')[from-1]&&op.value.startsWith('L'+to+' · '),'Source '+k);
        }
        if(!firstEye)firstEye=r.observation;
        check(v.readings===1&&firstEye.every((x,i)=>x===r.observation[i]),'Sensor changed');
        if(v.actual){
          check(v.actual.tick===v.applied&&r.pose===v.actual.pose,'Index mismatch');
          check(v.joint.every((x,j)=>x===.014*weights[j*8+v.actual.pose]),'Wrong command');
        }
        if(k==='advance')check(v.measured+1===v.steps,'Expected a pending measurement');
        else check(v.measured===v.steps,'Late measurement');
        if(v.measured===v.steps)check(axis.every((x,j)=>x===v.axis[j]),'Measured axis');
        const count=key=>op.calls?.reduce((n,x)=>n+(x.path===key?x.n:0),0)||0;
        if(k==='play')check(count('tick › play › int')===48&&count('tick › play › ord')===1056,'One-line program');
        if(k==='emit')check(op.calls.filter(x=>x.path.endsWith('ir::decode_row')).reduce((n,x)=>n+x.n,0)===48,'VM lookups');
        if(k==='bind')check(count('tick › binding › vm::begin_pen')===1,'VM not suspended');
        if(k==='patch')check(count('tick › compare › ir::patch_cell')===1,'No width test');
        if(k==='advance')check(count('tick › advance › mj_step')===1,'No physics');
        if(k==='write')check(count('tick › ctrl.set')===1,'No write');
        if(k==='21')check(v.mask.length===6,'Wrong replacement');
        if(k==='22')check(v.edit===(grip==='seven-third'?2:7),'Wrong pose');
        if(v.mode==='planning'){
          plan.push(k);branches[k]=op.owner;
        }
        return r;
      }
      let last=await frame('start');
      while(last.paired.key!=='write')last=await frame('step');
      check(plan[0]==='eye'&&plan.includes('play'),'Missing input');
      check(cfg.seven?plan.includes('join')&&!plan.includes('emit'):plan.includes('emit')&&!plan.includes('join'),'Wrong planner');
      if(cfg.hour)check(plan.includes('42')!==cfg.base,'Hour replacement');
      if(cfg.seven&&!cfg.hour)check(plan.includes('22')!==cfg.base&&plan.includes('44')===cfg.base,'Minute replacement');
      for(let n=0;n<8;n++)last=await frame('step');
      const jump=await frame('checkpoint');
      const v=jump.paired;
      check(v.key==='write'&&v.applied===v.first&&v.steps===4*v.first,'Incomplete jump');
      const before=v.pen;
      const first=await frame('step');
      check(first.paired.key==='advance'&&first.paired.steps===v.steps+1,'Did not resume solver');
      check(first.paired.pen.some((x,i)=>x!==before[i])||v.floor,'No pen motion');
      for(let n=0;n<4;n++)last=await frame('advance',{seconds:.018,mode:'1'});
      check(last.paired.steps>v.steps,'Clock did not move');
      await frame('reset');
      const again=await frame('checkpoint');
      check(JSON.stringify(v)===JSON.stringify(again.paired),'Checkpoint after reset differed');
      const done=await frame('finish');
      check(done.done&&done.paired.steps===12000,'Bad terminal state');
      await frame('reset');
      reports.push({grip,seed,plan,branches,frames,maxCenter,maxRotation,maxAxis,ops:[...ops],
        first:v.first,changed:v.vm?.diff??v.changed,pose:v.actual.pose,pass:done.paired.score.passed});
      worker.terminate();model.delete();
    }
    for(const grip of subset?subset.split(','):Object.keys(modes)){
      const cfg=config(grip);
      await run(grip,cfg.seven?cfg.hour?1034320:1034312:inputs.boundary);
    }
    return reports;
  },subset);
  if(prohibited.length)throw Error('Worker fetched comparison data');
  console.log(JSON.stringify({chrome,frames:report.reduce((n,x)=>n+x.frames,0),prohibited,report},null,2));
});
