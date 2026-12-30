// Start a static server under docs/. Use Playwright with Chrome.
// node tools/jepa4948/browser.mjs http://127.0.0.1:8080/ [plain,cube]
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {starts} from '../../docs/lab/jepa4948/trials.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,filter]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
async function test(opts){
  const {base,options,capture}=opts;
  const [{Runner},{load},{default:init},r]=await Promise.all([
    import(base+'runner.js'),import(base+'jepa4948/index.js'),import(base+'vendor/mj42/init.js'),
    fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),task=await load({mj,options});
  const runner=new Runner(task),{indices:i,data:d}=task;
  const calls={},counts={},sample=[],seq=[],inputs=[];
  function check(ok,msg){if(!ok)throw Error(msg)}
  function event(){
    const before=d.time;
    runner.step();
    if(runner.done)return;
    const {line}=runner.event,kind=Object.keys(i).find(k=>i[k]===line);
    counts[kind]=(counts[kind]||0)+1;
    const p=task.detail().robot5;
    check((kind==='step')===(d.time!==before),'Wrong integration line');
    check(p.stage===kind,'Mismatched trace');
    check((kind==='result')===(task.result()!==null),'Early result');
    check((kind==='view')===Boolean(p.pixels),'Wrong camera line');
    if(kind==='ctrl'&&capture)inputs.push(...d.ctrl);
    if(kind==='command')check(p.visits.at(-1)>0,'Missing program line');
    if(kind==='view'){
      check(p.pixels.length===3225600,'Incorrect frame dimensions');
      sample.push(p.step);
    }
    for(const {path,n} of runner.log.calls??[])calls[path]=(calls[path]||0)+n;
    check(runner.count<30004,'Runaway policy');
    return [kind,runner.event.value,p.frames,p.step,p.visits.join(',')];
  }
  check(task.result()===null&&d.time===0,'Expected fresh start');
  for(let k=0;k<240;k++)seq.push(event());
  runner.reset();
  check(task.result()===null&&d.time===0&&task.detail().robot5.at===null,'Reset');
  for(const x of [calls,counts])for(const key of Object.keys(x))delete x[key];
  sample.length=0;inputs.length=0;
  for(const prior of seq)check(JSON.stringify(prior)===JSON.stringify(event()),'Nondeterministic replay');
  while(!runner.done)event();
  const result=task.result();
  check(Object.keys(calls).some(path=>path.includes('brain.T › cv2.solvePnP')),'Missing pose solver');
  check(counts.step===counts.command*5&&counts.ctrl===counts.step,'Counts');
  check(counts.need===counts.command&&counts.view===result.frames,'Frames');
  check(counts.result===1,'Final checks');
  task.dispose();
  return {...options,result,counts,sample,paths:Object.keys(calls).length,inputs};
}
try{
  const directory=process.env.JEPA_TRACES;
  if(directory)mkdirSync(directory,{recursive:true});
  const page=await browser.newPage();
  const base=new URL('lab/',root).href;
  await page.goto(base+'jepa4948/files.json');
  for(const [task,startsForTask] of Object.entries(starts)){
    if(filter&&!filter.split(',').includes(task))continue;
    for(const [index,seed] of startsForTask){
      const options={task,index,seed};
      const script='('+test.toString()+')('+JSON.stringify({base,options,capture:!!directory})+').then(v=>postMessage(v),e=>postMessage({error:e.message,stack:e.stack}))';
      const row=await page.evaluate(src=>new Promise((resolve,reject)=>{
        const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
        const worker=new Worker(url,{type:'module'});
        worker.onerror=e=>reject(Error(e.message));
        worker.onmessage=({data:r})=>{worker.terminate();URL.revokeObjectURL(url);resolve(r)};
      }),script);
      if(row.error)throw Error(JSON.stringify({options,...row}));
      if(directory)writeFileSync(join(directory,seed+'-browser.f64'),Buffer.from(new Float64Array(row.inputs).buffer));
      delete row.inputs;
      console.log(JSON.stringify(row));
    }
  }
}finally{await browser.close()}
