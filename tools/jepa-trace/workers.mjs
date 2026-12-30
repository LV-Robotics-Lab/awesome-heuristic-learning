// node tools/jepa-trace/workers.mjs http://127.0.0.1:8000/ [id ...]
// Sequential, production ES-module workers. No prerecorded poses or policy mocks.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [url,...requested]=process.argv.slice(2);
const root=new URL('lab/',url).href;
const defaults=['fivedemos','jepa2265','jepa1593','jepa4948','jepa-jiufeng',
  'jepa-copula','jepa-fivecpu','jepa4868','jepa999','code2jepa','demoparty','myjepa',
  'jepa4868?task=jepa&layout=16','jepa4948?task=push&layout=127599501830019',
  'jepa2265?task=airpods_insertion&layout=642','jepa-fivecpu?task=airpods&layout=50',
  'myjepa?task=marker&layout=549','fivedemos?task=pods&revision=first'];

// Read expectations in Node only, after the browser returns its measured result.
// The CSV files used here contain simple, comma-free fields.
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const json=file=>JSON.parse(read(file));
function csv(file,task,i){
  const [header,...rows]=read(file).trim().split('\n');
  const row=rows.find(v=>v.startsWith(task+','+(i+1)+','));
  if(!row)return null;
  const columns=row.split(',');
  return Object.fromEntries(header.split(',').map((k,j)=>[k,columns[j]]));
}
function compare(data){
  const {id,options:o,ok,time,sample,shots}=data;
  const match=r=>r.task===o.task;
  const seconds=n=>assert.ok(Math.abs(parseFloat(time)-n)<.00051,time+' ≠ '+n);
  if(id==='jepa2265'||id==='jepa1593'){
    const row=json('jepa2265/verification.json').trials.find(r=>match(r)&&r.case===o.layout&&r.revision===o.revision);
    assert.equal(sample,row.seed);assert.equal(ok,row.browser.success);seconds(row.browser.steps*.002);
    assert.deepEqual(shots,row.browser.frames);
  }else if(id==='jepa4948'){
    const row=json('jepa4948/verification.json').trials.find(r=>match(r)&&r.index===o.index);
    assert.equal(String(o.seed),String(row.seed));assert.equal(ok,!!row.browser.ok);seconds(row.operations.step*.004);
    assert.equal(shots,row.browser.frames);
  }else if(id==='jepa-jiufeng'){
    const row=json('jepalive/verification.json').cases.find(r=>match(r)&&String(r.seed)===String(o.seed)&&r.revision===o.revision);
    if(row){assert.equal(ok,row.chrome.verdict);seconds(row.chrome.steps*.02);assert.equal(shots,row.chrome.rgb_count)}
  }else if(id==='demoparty'){
    const row=json('demoparty/verification.json').pairs.find(r=>match(r)&&String(r.layout)===o.layout);
    if(row){assert.equal(ok,row.browser);seconds(row.cycles[1]*.02);assert.equal(shots,row.images[1])}
  }else if(id==='jepa999'||id==='code2jepa'){
    const rows=json('code2jepa/'+(id==='jepa999'?'cheng-':'')+'browser.json').runs;
    const row=rows.find(r=>match(r)&&String(r.seed)===String(o.seed));
    if(row&&o.offset.every(x=>x===0)){assert.equal(ok,row.passed);seconds(row.ticks*.02)}
  }else if(id==='jepa4868'||id==='jepa-fivecpu'||id==='myjepa'){
    const tang=id==='jepa4868',my=id==='myjepa';
    const row=csv(tang?'gaofive/tang.csv':my?'myjepa/browser.csv':'gaofive/gao.csv',o.task,o.index);
    if(!row&&my)return;
    assert.equal(ok,Number(tang?row.tracked:row.chrome_ok)===1);
    if(!my)assert.equal(String(sample),row.seed);
    if(tang)assert.ok(Math.abs(data.residual-Number(row.residual_mm))<1e-7);
    else if(!my){seconds(Number(row.commands)*.02);assert.equal(shots,Number(row.frames_read))}
  }else if(id==='fivedemos'){
    const row=json('fivedemos/reference.json').find(r=>match(r)&&String(r.seed)===String(o.seed)&&r.revision===o.revision);
    if(row){assert.equal(ok,row.ok);seconds(row.sim_s)}
  }
}

async function test({root,id,search}){
  const {tables}=await import(root+'tables.js');
  const {dir}=tables[id];
  const custom={fivedemos:'tableOptions',copula:'copulaOptions',code2jepa:'codeOptions'};
  const menu=['copula','code2jepa'].includes(dir)?'menu':'controls';
  const controls=await import(root+dir+'/'+menu+'.js');
  const options=controls[custom[dir]||'settings'](new URLSearchParams(search),id);
  const w=new Worker(root+'worker.js',{type:'module'});
  const assert=(ok,msg)=>{if(!ok)throw Error(id+' '+msg)};
  function send(action,params={}){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error(id+' timeout '+action)),90000);
      w.onmessage=({data:s})=>{clearTimeout(timer);if(s.error)reject(Error(id+' '+s.error));else resolve(s)};
      w.onerror=e=>{clearTimeout(timer);reject(Error(id+' '+e.message))};
      w.postMessage({action,...params});
    });
  }
  const same=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
  const pose=(s,t)=>same(s.pos,t.pos)&&same(s.rot,t.rot);
  const tang=id==='jepa4868';
  const steps=tang?850:48;
  const sensor=new Set();
  const paths=new Set();
  let advances=0,moves=0,images=0,visits=0,held=0,cancellations=0,terminals=0;
  function result(s){
    const p=s.paired||s.robot5||s.piper||s.yam;
    return p?p.pass:s.five?s.five.score:s.myjepa?s.myjepa.done||null:s.score;
  }
  function ready(s){
    assert(s.line===-1&&!s.done&&s.reset&&!s.trace.seq&&!s.trace.ops.length,'expected empty trace');
    assert(s.pos.length>0&&s.rot.length===3*s.pos.length,'pose vector sizes');
    assert(result(s)==null,'premature result');
  }
  function observe(before,s,labels){
    if(s.done)return;
    visits++;
    const {line,trace}=s,op=trace.ops.at(-1);
    assert(line===op.line&&op.value===s.values[line]&&labels[line],'wrong active statement');
    assert(trace.visited[line]===trace.seq&&!trace.complete,'wrong visit');
    assert(trace.seq===before.trace.seq?trace.ops.length===before.trace.ops.length+1:
      trace.seq===before.trace.seq+1&&trace.ops.length===1,'step skipped a statement');
    assert(op.owner==='tick'||op.owner.startsWith('tick › '),'missing caller');
    for(const c of op.calls||[]){
      assert(c.path.startsWith(op.owner+' › ')&&Number.isSafeInteger(c.n)&&c.n>0,'broken call '+c.path);
      paths.add(c.path);
    }
    const called=name=>op.calls?.some(c=>c.path.endsWith(' › '+name));
    const changed=!pose(before,s);
    const p=s.paired||s.piper||s.robot5||s.yam;
    const integrates=called('mj_step')||called('mj.mj_step')||called('send')||called('servo_step')||called('dequeue');
    if(changed){
      moves++;
      assert(integrates||p?.stage==='carry'||(tang&&called('render')),'pose changed on '+labels[line]);
    }
    if(s.time!==before.time){
      advances++;
      assert(integrates||tang&&called('render'),'clock advanced on '+labels[line]);
    }
    if(p){
      assert((p.stage==='step')===(s.time!==before.time),'incorrect physics time');
      const expected=Boolean(s.paired?p.stage==='see':s.piper?p.stage==='look':
        s.robot5?p.stage==='view':p.stage==='capture');
      assert(Boolean(p.pixels)===expected,'camera out of phase');
      if(p.pixels){
        if(s.robot5)assert(op.calls.some(c=>c.path.endsWith('eye.view › Sensor.render › sensor.observe')),'missing sensor caller');
        const n=s.paired||s.piper?230400:s.robot5?3225600:3686400;
        assert(p.pixels.length===n,'RGB dimensions');
      }
      if(s.paired&&['action','request'].includes(p.stage)){
        assert(called('policy'),'missing generator start or resume');
        assert(Number.isInteger(p.line)&&p.line>0,'missing suspended line');
      }
      if(s.piper&&called('resume')){
        assert(called(options.revision==='reactive'?'tracking.run':'policy.run'),'missing resumed policy');
      }
    }
    if(called('servo_step'))assert(op.calls.find(c=>c.path.endsWith(' › mj_step'))?.n===5,'motor substeps');
    if(id==='jepa-fivecpu'&&called('send'))assert(op.calls.find(c=>c.path.endsWith(' › batch'))?.n===5,'servo batches');
    if(s.five?.rgb){
      assert(called(tang?'render':s.five.corrected?'correct':'rgb'),'incorrect RGB time');
      assert(s.five.rgb.length===(tang?230400:720000),'invalid RGB size');
    }
    if(p?.pixels||s.five?.rgb||s.myjepa?.frame){images++;sensor.add(line)}
    if(result(s)!=null){
      terminals++;
      assert(line===labels.length-1,'premature terminal data');
    }
    if(tang){
      if(s.five.cancelled&&!before.five.cancelled)cancellations++;
      if(called('dequeue'))assert(s.readout[2][1]==='—','old tip after a new joint command');
      if(labels[line]==='tip = fk(q)'){
        // rig() places contact pads symmetrically around the same tool tip.
        const z=(s.pos.at(-1)+s.pos.at(-7))*500;
        assert(Math.abs(parseFloat(s.readout[2][1])-z)<.006,'tip height differs from rendered pads');
        const xy=[0,1].map(j=>(s.pos.at(j-3)+s.pos.at(j-9))*500);
        const [x,y]=op.value.split(', ').map(parseFloat);
        assert(Math.hypot(x-xy[0],y-xy[1])<.008,'FK point differs from rendered pads');
        held++;
      }
    }
  }
  try{
    const start=await send('start',{id,options,zh:false,seed:4});
    ready(start);
    const {lines}=start;
    assert(start.raw||start.sourceSpec,'no original program');
    assert(lines.length===start.guide.notes.length,'explanation count');
    let s=start,first;
    for(let i=0;i<steps&&!s.done;i++){
      const before=s;
      s=await send('step');
      observe(before,s,lines);
      first??=s;
    }
    assert(paths.size>0&&moves>0&&advances>0,'static run');
    if(tang){
      assert(s.done&&terminals===1&&held>0,'approach boundary');
      assert(cancellations===(options.task==='tracking'?2:0),'wrists');
    }
    const stale=s;
    s=await send('reset',{seed:4});ready(s);
    assert(pose(start,s)&&start.time===s.time,'non-reproducible reset');
    // A sub-delay trace pulse cannot advance a statement.
    const paused=await send('advance',{seconds:.01,mode:'trace'});
    assert(pose(start,paused)&&paused.line===-1&&!paused.trace.seq,'advanced early');
    s=await send('step');
    assert(pose(first,s)&&JSON.stringify(first.trace)===JSON.stringify(s.trace),'non-reproducible first step');
    s=await send('advance',{seconds:.041,mode:'1'});
    const final=await send('finish');
    assert(final.done&&final.finished&&final.trace.complete&&result(final)!=null,'unfinished trial');
    if(tang)assert(pose(stale,final)&&JSON.stringify(stale.five.score)===JSON.stringify(final.five.score),'different fast outcome');
    const reset=await send('reset',{seed:4});ready(reset);
    assert(pose(start,reset),'different post-result reset');
    const p=final.paired||final.piper||final.robot5||final.yam;
    const measured=p?p.pass:final.myjepa?final.readout.at(-1)[1]==='Pass':(result(final).ok??result(final).passed);
    assert([true,false,1,0].includes(measured),'missing measured verdict');
    const ok=Boolean(measured);
    return {id,options,ok,shots:p?.frames??final.five?.number,visits,moves,advances,paths:paths.size,images,cameras:[...sensor],
      time:final.time,outcome:final.readout.at(-1)[1],sample:final.paired?.seed??final.five?.seed,residual:final.five?.score?.mm,
      held,cancellations};
  }finally{w.terminate()}
}
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(root+'tables.js');
  for(const query of requested.length?requested:defaults){
    const [id,search='']=query.split('?');
    const data=await page.evaluate(test,{root,id,search});
    assert.equal(data.id,id);
    compare(data);
    console.log(JSON.stringify(data));
  }
}finally{await browser.close()}
