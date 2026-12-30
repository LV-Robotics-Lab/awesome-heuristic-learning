// Start a static server under docs/. Use Playwright with Chrome.
// node tools/demoparty/browser.mjs http://127.0.0.1:8080/ [jepa,cube] [default,42]
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {tasks,layouts} from '../../docs/lab/demoparty/trials.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,filter,seeds]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
async function test(opts){
  const {base,options,capture}=opts;
  const [{Runner},{load}]=await Promise.all([
    import(base+'runner.js'),import(base+'demoparty/index.js')]);
  const task=await load({options});
  const runner=new Runner(task),{indices:i,data:d}=task;
  const calls={},counts={},sample=[],seq=[],inputs=[],phases=[];
  function check(ok,msg){if(!ok)throw Error(msg)}
  function event(){
    const before=d.time;
    runner.step();
    if(runner.done)return;
    const {line}=runner.event,kind=Object.keys(i).find(k=>i[k]===line);
    counts[kind]=(counts[kind]||0)+1;
    const p=task.detail().yam;
    check((kind==='step')===(d.time!==before),'Wrong integration line');
    check(p.stage===kind,'Mismatched trace');
    check((kind==='result')===(task.result()!==null),'Early result');
    check((kind==='capture')===Boolean(p.pixels),'Wrong camera line');
    if(kind==='ctrl'){
      const {phase,issued}=task.audit();
      if(phases.at(-1)?.[1]!==phase)phases.push([p.cycles,phase]);
      if(capture)inputs.push(...issued);
    }
    if(kind==='judge')check(p.visits.at(-1)<0,'Missing judge line');
    if(kind==='command')check(p.visits.at(-1)>0,'Missing program line');
    if(kind==='capture'){
      check(p.pixels.length===3686400,'Incorrect frame dimensions');
      sample.push(p.cycles);
    }
    for(const {path,n} of runner.log.calls??[])calls[path]=(calls[path]||0)+n;
    check(runner.count<30004,'Runaway policy');
    return [kind,runner.event.value,p.frames,p.cycles,p.visits.join(',')];
  }
  check(task.result()===null&&Math.abs(d.time-.1)<1e-9,'Expected fresh start');
  for(let k=0;k<82;k++)seq.push(event());
  runner.reset();
  check(task.result()===null&&Math.abs(d.time-.1)<1e-9&&task.detail().yam.at===null,'Reset');
  for(const x of [calls,counts])for(const key of Object.keys(x))delete x[key];
  phases.length=0;sample.length=0;inputs.length=0;
  for(const prior of seq)check(JSON.stringify(prior)===JSON.stringify(event()),'Nondeterministic replay');
  while(!runner.done)event();
  const result=task.result();
  check(Object.keys(calls).some(path=>path.includes(' › cv2.')),'Missing OpenCV');
  check(counts.step===counts.command&&counts.ctrl===counts.step,'Counts');
  check(counts.need===counts.command&&counts.capture===result.frames,'Frames');
  check(counts.result===1&&counts.judge===counts.command&&counts.stop===counts.command,'Final checks');
  const {msaa}=task.audit();task.dispose();
  return {...options,result,counts,requests:sample,phases,msaa,paths:Object.keys(calls).length,inputs};
}
try{
  const directory=process.env.YAM_TRACES;
  if(directory)mkdirSync(directory,{recursive:true});
  const page=await browser.newPage();
  const base=new URL('lab/',root).href;
  await page.goto(base+'demoparty/files.json');
  for(const task of tasks){
    if(filter&&!filter.split(',').includes(task))continue;
    for(const layout of layouts){
      if(seeds&&!seeds.split(',').includes(layout))continue;
      const options={task,layout};
      const script='('+test.toString()+')('+JSON.stringify({base,options,capture:!!directory})+').then(v=>postMessage(v),e=>postMessage({error:e.message,stack:e.stack}))';
      const row=await page.evaluate(src=>new Promise((resolve,reject)=>{
        const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
        const worker=new Worker(url,{type:'module'});
        worker.onerror=e=>reject(Error(e.message));
        worker.onmessage=({data:r})=>{worker.terminate();URL.revokeObjectURL(url);resolve(r)};
      }),script);
      if(row.error)throw Error(JSON.stringify({options,...row}));
      if(directory)writeFileSync(join(directory,task+'-'+layout+'.f64'),Buffer.from(new Float64Array(row.inputs).buffer));
      delete row.inputs;
      console.log(JSON.stringify(row));
    }
  }
}finally{await browser.close()}
