// Drive the gallery's exact Runner one operation at a time, with no saved
// commands or progress frames. The only private input is the original 365 B file.
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {launch} from './serve.mjs';
const [file,dest,subset='',modes='ws,base']=process.argv.slice(2);
if(!file||!dest)throw Error('node browser.mjs /path/to/365b.py chrome.jsonl [seed,seed] [ws,base]');
const priority=[11937687497,11937686784,11937686786,11937686802,11937686877,11937686791,11937686887,11937686828,11937687807];
const seeds=subset?subset.split(',').map(Number):[...new Set([...priority,...Array.from({length:1024},(_,i)=>11937686784+i)])];
if(!seeds.every(s=>Number.isInteger(s)&&s>=11937686784&&s<=11937687807))throw Error('Unexpected seed');
const done=new Set(existsSync(dest)?readFileSync(dest,'utf8').split('\n').filter(Boolean).map(x=>{
  const {variant,seed}=JSON.parse(x);return variant+'/'+seed;
}):[]);
const since=Date.now();
await launch(file,async(page,origin,chrome)=>{
  for(const variant of modes.split(',')){
    if(!['ws','base'].includes(variant))throw Error('Unexpected variant');
    const list=seeds.filter(seed=>!done.has(variant+'/'+seed));
    if(!list.length)continue;
    await page.goto(origin+'/empty');
    await page.evaluate(async ({base,scalar})=>{
      const [{load},{Runner}]=await Promise.all([import('./lab/pen/index.js'),import('./lab/runner.js')]);
      const task=await load({zh:false,signal:new AbortController().signal,
        options:{grip:base?'whole-base':'whole'},accelerate:!scalar});
      const runner=new Runner(task),tables=task.guide.tables;
      const samplesAt=[4,56,80,144,224,288,400,1000,2000,6000,11000,12000];
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        v=>v.toString(16).padStart(2,'0')).join('');
      const assert=(ok,message)=>{if(!ok)throw Error(message)};
      assert(new TextEncoder().encode(task.raw).length===(base?365:30019),'Policy length');
      window.run=async seed=>{
        const start=performance.now();
        runner.reset(seed);
        const initial=task.audit(),s=initial.s,release=Array.from(task.data.qpos.subarray(22));
        assert(seed===s.seed&&!initial.eye&&!task.data.time&&!initial.commands&&!s.ready,'Reset mismatch');
        const counters={reads:0,policy:0,ord:0,int:0,expand:0,writes:0,steps:0,measured:0,prefix:0,timed:0,audit:0,planner:0};
        let eye=null;
        while(!runner.done){
          if(!runner.next())continue;
          const op=runner.ops.at(-1),k=s.key;
          assert(op.line===runner.event.line&&op.value===runner.event.value,'Trace mismatch at '+k);
          if(s.line)assert(op.value.startsWith('L'+s.line+' · '),'Wrong source annotation');
          for(const c of op.calls||[]){
            if(c.path==='tick › observe')counters.reads+=c.n;
            if(c.path==='tick › '+(base?'play':'plan'))counters.policy+=c.n;
            if(c.path==='tick › plan › expand')counters.expand+=c.n;
            if(c.path==='tick › play › int')counters.int+=c.n;
            if(c.path==='tick › play › ord')counters.ord+=c.n;
            if(c.path==='tick › advance › mj_step')counters.steps+=c.n;
            if(c.path==='tick › measure')counters.measured+=c.n;
            if(c.path==='tick › analyze')counters.audit+=c.n;
          }
          if(k==='eye')eye=task.getObservation();
          assert(eye&&eye===task.getObservation(),'Changed observation');
          if(s.mode==='planning'){
            assert(task.data.time===0&&release.every((v,i)=>task.data.qpos[i+22]===v),'Motion during planning');
            if(k==='433')counters.prefix++;
            if(k==='448')counters.timed++;
            if(k!=='eye'&&k!=='0')assert(op.owner==='tick › '+(base?'play':'plan'),'Bad owner '+k);
            counters.planner++;
          }
          if(k==='write'){
            const {row,commands,pose,applied}=task.audit();
            const raw=base?null:tables.rows[pose.table][pose.index];
            assert(applied===counters.writes&&counters.steps===4*applied,'Wrong write clock');
            for(let j=0;j<22;j++){
              const listed=base?.014*task.weights[j*8+pose.index]:Math.fround(raw[j+1]/100);
              assert(listed===row[j]&&row[j]===task.data.ctrl[2*j]&&
                row[j]===commands[(base?applied%48:applied)*22+j],'Wrong target at '+applied+' joint '+j);
            }
            counters.writes++;
          }
          if(k==='advance'){
            assert(Math.abs(task.data.time-.005*counters.steps)<2e-10,'Wrong physics clock');
            assert(counters.measured+1===counters.steps,'Wrong measure order');
          }
          if(k==='measure')assert(counters.measured===counters.steps,'Changed measurement clock');
        }
        const {track,commands,score,diag,windows}=task.audit();
        assert(counters.reads===1&&s.readings===1&&counters.policy===1,'Wrong sensor or policy count');
        assert(counters.expand===(base?0:39)&&counters.prefix===(base?0:36)&&counters.timed===(base?0:23),'Eager loop count');
        assert(counters.ord===(base?1056:0)&&counters.int===(base?48:0),'Python decoder calls');
        assert(counters.writes===3000&&counters.steps===12000&&counters.measured===12000,'Did not run to 60 s');
        assert(!score.warning&&score.reason!=='warning'&&counters.audit===Number(score.passed),'Wrong audit condition');
        const hash=await digest(commands);
        assert(hash===task.direct(),'Untouched Python returned different commands');
        const samples={};
        for(const k of samplesAt)samples[k]=Array.from(track.subarray(7*k,7*k+7));
        assert(samples[12000].every((x,i)=>x===task.data.qpos[22+i]),'Wrong final pose');
        const out={version:task.guide.version,fused:task.mj.accelerated,commands:hash,release,eye,samples,
          ...score,counters,direct:true,seconds:(performance.now()-start)/1e3};
        if(base)out.phase=s.phase;
        else{
          const {input,group,angle,center,signs,flight,timed,stage,features,offset,threshold,adjust,changes}=s;
          out.input=input;out.plan={group,angle,center,signs,flight,timed,stage,features,offset,threshold,adjust};
          out.writes=changes;
        }
        if(diag){
          const {calls,events,samples:pairs,...audit}=diag;
          assert(calls.join('|')==='analyze|analyze › axis|analyze › projected','Oracle call chain');
          assert(events.length===audit.whole_crossings&&pairs.length===events.length,'Event count');
          assert(events.filter(e=>e.at(-1)).length===audit.verified_turns,'Turn count');
          assert(pairs.every(turn=>turn.length===5&&turn.every(([x,y,u,v])=>Math.hypot(x-u,y-v)<=.2300000001)),'Cap geometry');
          out.stripError=Math.max(...windows.map((x,i)=>Math.abs(x-audit.windows_5s[i])));
          assert(out.stripError<1e-9,'Live sweep differs from checker');
          out.audit=audit;
        }
        return out;
      };
    },{base:variant==='base',scalar:!!process.env.PW_SCALAR});
    for(const seed of list){
      const result=await page.evaluate(seed=>window.run(seed),seed);
      appendFileSync(dest,JSON.stringify({variant,seed,chrome,...result})+'\n');
      done.add(variant+'/'+seed);
      if(done.size%32===0||priority.includes(seed)||seed===list.at(-1))
        console.log(done.size,variant,seed,result.passed,result.audit?.passed,result.turns.toFixed(5),
          result.seconds.toFixed(3)+' s',((Date.now()-since)/1000).toFixed(2)+' s total');
    }
  }
});
