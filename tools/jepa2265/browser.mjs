// Start a static server under docs/. Use Playwright with Chrome.
// node tools/jepa2265/browser.mjs http://127.0.0.1:8080/ [0,2,84] [brian|release]
import {createRequire} from 'node:module';
import {layouts} from '../../docs/lab/jepa2265/trials.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,filter,revision]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
async function test(opts){
  const {base,options}=opts;
  const [{Runner},{load},{default:init},r]=await Promise.all([
    import(base+'runner.js'),import(base+'jepa2265/index.js'),import(base+'vendor/mj42/init.js'),
    fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),task=await load({mj,options});
  const runner=new Runner(task),{indices:i,data:d}=task;
  const calls={},counts={},sample=[],seq=[];
  function check(ok,msg){if(!ok)throw Error(msg)}
  function event(){
    const before=d.time;
    runner.step();
    if(runner.done)return;
    const {line}=runner.event,kind=Object.keys(i).find(k=>i[k]===line);
    counts[kind]=(counts[kind]||0)+1;
    const p=task.detail().paired;
    check((kind==='step')===(d.time!==before),'Wrong integration line');
    check(p.stage===kind,'Mismatched trace');
    check((kind==='score'||kind==='timeout')===(task.result()!==null),'Early result');
    check((kind==='see')===Boolean(p.pixels),'Wrong camera line');
    if(kind==='request'||kind==='action')check(Number.isInteger(p.line)&&p.line>=1,'Missing source line');
    if(kind==='see'){
      check(p.pixels.length===230400,'Incorrect frame dimensions');
      sample.push([p.which,p.steps]);
    }
    for(const {path,n} of runner.log.calls??[])calls[path]=(calls[path]||0)+n;
    check(runner.count<30004,'Runaway policy');
    return [kind,runner.event.value,p.line,p.steps,p.visits.join(',')];
  }
  check(task.result()===null&&d.time===0,'Expected fresh start');
  for(let k=0;k<240;k++)seq.push(event());
  runner.reset();
  check(task.result()===null&&d.time===0&&task.detail().paired.at===null,'Reset');
  for(const x of [calls,counts])for(const key of Object.keys(x))delete x[key];
  sample.length=0;
  for(const prior of seq)check(JSON.stringify(prior)===JSON.stringify(event()),'Nondeterministic replay');
  while(!runner.done)event();
  const result=task.result();
  check(Object.keys(calls).some(path=>path.includes('policy › ')),'Missing nested call');
  if(!result.error){
    check(counts.step===result.steps&&counts.ctrl===result.steps&&counts.action===result.steps,'Counts');
    check(counts.see===result.frames.reduce((a,b)=>a+b),'Frames');
  }
  task.dispose();
  return {...options,result,counts,sample,paths:Object.keys(calls).length};
}
try{
  const page=await browser.newPage();
  const base=new URL('lab/',root).href;
  await page.goto(base+'jepa2265/files.json');
  for(const [task,ids] of Object.entries(layouts)){
    for(const layout of ids){
      if(filter&&filter!=='all'&&!filter.split(',').includes(String(layout)))continue;
      for(const name of revision?[revision]:['brian','release']){
        const options={task,layout,revision:name};
        const script='('+test.toString()+')('+JSON.stringify({base,options})+').then(v=>postMessage(v),e=>postMessage({error:e.message,stack:e.stack}))';
        const row=await page.evaluate(src=>new Promise((resolve,reject)=>{
          const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
          const worker=new Worker(url,{type:'module'});
          worker.onerror=e=>reject(Error(e.message));
          worker.onmessage=({data:r})=>{worker.terminate();URL.revokeObjectURL(url);resolve(r)};
        }),script);
        if(row.error)throw Error(JSON.stringify({options,...row}));
        console.log(JSON.stringify(row));
      }
    }
  }
}finally{await browser.close()}
