// Exercise the real gallery task and Runner. A second unmodified call to
// each program at the end checks that inspection did not change its output.
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {launch} from './serve.mjs';
const [source,dest,which='minute',arg='',extra='']=process.argv.slice(2);
if(!source||!dest)throw Error('node browser.mjs unitree results.jsonl minute|hour|vm|python [seeds] [grips]');
const edge=JSON.parse(readFileSync(new URL('./frontier.json',import.meta.url),'utf-8')).seed;
const hourSeeds=[1034200,1034202,1034312,1034241,1034228,1034281,1034242];
const front=[...hourSeeds,1034218,1034327];
const plans={minute:['seven','seven-base','seven-early','seven-third'],
  hour:['seven-hour','seven-hour-base'],vm:['noesis','noesis-wide'],python:['noesis-base','noesis-wide-base']};
const grips=extra?extra.split(','):plans[which],range=(first,n)=>Array.from({length:n},(_,i)=>first+i);
if(!grips.every(g=>plans[which].includes(g)))throw Error('Wrong suite');
const initial=which==='minute'?[...front,...range(1034200,128)]:which==='hour'?hourSeeds:
  [edge,...range(845230,128),...range(1845230,1024)];
const seeds=[...new Set(arg?arg.split(',').map(Number):initial)];
const done=new Set(existsSync(dest)?readFileSync(dest,'utf8').split('\n').filter(Boolean).map(x=>{
  const row=JSON.parse(x);return row.grip+'/'+row.seed;
}):[]);
const since=Date.now();
await launch(source,async(page,origin,chrome)=>{
  for(const grip of grips){
    const todo=seeds.filter(n=>!done.has(grip+'/'+n));
    if(!todo.length)continue;
    await page.goto(origin+'/empty');
    await page.evaluate(async ({grip,scalar})=>{
      const [{load},{Runner},{config}]=await Promise.all([import('./lab/pen/index.js'),import('./lab/runner.js'),
        import('./lab/pen/paired/options.js')]);
      const cfg=config(grip);
      const task=await load({zh:false,signal:new AbortController().signal,options:{grip},accelerate:!scalar});
      const runner=new Runner(task);
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        b=>b.toString(16).padStart(2,'0')).join('');
      const assert=(ok,x)=>{if(!ok)throw Error(grip+' '+x)};
      const src=task.guide.originals,bytes=s=>new TextEncoder().encode(s).length;
      assert(bytes(src[cfg.file])===365&&(cfg.seven||bytes(src[cfg.noe])===324),'source size');
      assert(task.raw===src[task.guide.primary]&&task.source===cfg.source,'source link');
      window.run=async seed=>{
        const start=performance.now();
        assert(cfg.valid(seed),'unknown seed');
        runner.reset(seed);
        const {s,frames,eye:e,commands:a}=task.audit();
        assert(!e&&!a&&!s.ready&&!task.data.time&&!s.readings&&s.seed===seed,'reset');
        let eye=null,writes=0,steps=0,measures=0,jumps=0;
        const plan=[],counter={};
        while(!runner.done){
          if(!runner.next())continue;
          const op=runner.ops.at(-1),k=s.key;
          assert(op.line===runner.event.line&&op.value===runner.event.value,'wrong trace row');
          if(s.span){
            const [file,from,to]=s.span;
            assert(op.value.startsWith('L'+to+' · ')&&src[file].split('\n')[from-1],'source mismatch '+k);
          }
          if(k==='eye')eye=task.getObservation();
          assert(eye&&eye===task.getObservation(),'sensor changed');
          if(s.mode==='planning'){
            assert(task.data.time===0&&frames[0].every((v,i)=>task.data.qpos[22+i]===v),'moved while planning');
            plan.push(k);
            for(const call of op.calls??[]){
              const key=call.path.slice('tick › '.length);
              counter[key]=(counter[key]||0)+call.n;
            }
          }
          if(k==='write'){
            const {actual:row,commands,joint}=task.audit();
            assert(row.tick===writes&&writes===s.applied&&writes*4===steps,'write clock');
            const i=writes<s.split?writes:s.split+(writes-s.split)%48;
            assert(i===row.index,'row index');
            for(let j=0;j<22;j++){
              const u=joint[j];
              assert(u===commands[22*i+j]&&u===task.data.ctrl[2*j]&&u===task.weights[8*j+row.pose]*.014,'control mismatch');
              if(!cfg.seven)assert(u===(s.vm.raw[22*row.pose+j]+s.vm.bias)*s.vm.gain,'VM weight mismatch');
            }
            if(task.checkpoint())jumps++;
            writes++;
          }
          if(k==='advance'){
            assert(op.calls?.at(-1)?.path==='tick › advance › mj_step','missing solver call');
            steps++;
            assert(measures+1===steps&&Math.abs(task.data.time-.005*steps)<1e-7,'physics clock');
          }
          if(k==='measure')assert(++measures===steps&&op.calls[0].path==='tick › measure','measurement');
        }
        const {score,commands,reference,candidate,prefix,minuteResult,full,window:blocks}=task.audit();
        assert(counter.observe===1&&counter.play===1&&counter['play › ord']===1056&&counter['play › int']===48,
          'wrong policy calls '+JSON.stringify(counter).slice(0,220));
        assert(jumps===1&&s.readings===1&&4*writes===steps&&measures===steps&&steps===score.steps,'control count');
        assert(!task.mj.warning()&&frames[steps].every((v,i)=>v===task.data.qpos[22+i]),'state mismatch');
        assert(steps===(cfg.hour&&!(score.floor&&score.floor<=12000)?720000+4*s.cut:12000),'duration');
        const refSHA=await digest(reference),hash=await digest(commands);
        assert(task.check()===refSHA,'instrumented Python differs');
        assert(s.digests.original===refSHA&&s.digests.applied===hash,'target digest differs');
        const stats={seed,plan,grip,phase:s.phase,refStart:s.ref,offset:s.offset,
          eye,steps,writes,commands:hash,refSHA,intro:s.split,frames,score,
          wide:cfg.wide,accelerated:task.mj.accelerated,python:task.guide.version,
          pyodide:task.guide.pyodide,numpy:task.guide.numpy};
        if(cfg.seven){
          assert(counter.library===1&&counter['library › play › ord']===1056,'library');
          assert(s.changed.length===(cfg.base?0:6),'replacement length');
          stats.prefix=await digest(prefix);
          stats.check=s.check;stats.minute=minuteResult;stats.cut=s.cut;
          if(s.check)assert(s.check.sha===stats.prefix,'prefix digest differs');
          if(cfg.hour){stats.full=full;stats.blocks=blocks}
        }else{
          const vm=s.vm,lookups=Object.keys(counter).filter(name=>name.endsWith('ir::decode_row'))
            .reduce((a,name)=>a+counter[name],0);
          assert(counter['compare › ir::patch_cell']===1&&vm.changes===62,'width update');
          assert(lookups===48&&vm.hits.every(n=>n===6)&&vm.bytes===227&&vm.params===176,'VM metadata');
          const rustSHA=await digest(candidate);
          assert(rustSHA===await digest(task.direct())&&rustSHA===s.digests.vm,'split VM differs');
          assert((cfg.base?refSHA:rustSHA)===hash,'wrong program supplied');
          stats.vm={rustSHA,changes:vm.changes,phase:vm.phase,start:s.predicted,changed:vm.diff.length,peak:vm.peak,
            matrixSHA:await digest(Uint8Array.from(vm.raw)),binarySHA:await digest(task.binary()),
            topology:vm.topology,behavior:vm.behavior,fuel:vm.fuel,bound:vm.bound,lookups};
        }
        stats.seconds=(performance.now()-start)/1e3;
        return stats;
      };
    },{grip,scalar:!!process.env.PW_SCALAR});
    for(const seed of todo){
      const row=await page.evaluate(n=>window.run(n),seed);
      appendFileSync(dest,JSON.stringify({...row,chrome})+'\n');
      done.add(grip+'/'+seed);
      if(done.size%32===0||done.size<6||seed===edge||seed===todo.at(-1)||front.includes(seed))
        console.log(done.size,grip,seed,Number(row.score.passed),row.score.turns.toFixed(5),row.score.floor,
          row.score.active??'',row.seconds.toFixed(3)+' s',((Date.now()-since)/1000).toFixed(2)+' s total');
    }
  }
});
