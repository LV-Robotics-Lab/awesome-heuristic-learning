// Exercise each selected start in its own worker, the same way a table switch does.
// No frames or actions recorded by this tool are inputs to the browser.
// Usage: node tools/gerald/browser.mjs http://127.0.0.1:4368/ /tmp/gerald-web [1,674] [small|robust]
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {featured} from '../../docs/lab/gerald/plans.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [root,out,filter='all',revision]=process.argv.slice(2);
if(!root||!out)throw Error('A docs URL and separate result folder are required');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
async function test({base,options}){
  const [{Runner},{load},{default:init},r]=await Promise.all([
    import(base+'runner.js'), import(base+'gerald/index.js'), import(base+'vendor/mj42/init.js'),
    fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),task=await load({mj,options});
  const runner=new Runner(task),{indices:i,data:d,model:m}=task;
  const keys=Object.keys(i),calls={},counts={},schedule=[],seq=[],raw=task.raw.split('\n');
  const starts={};
  for(const k of ['body_pos','body_quat','body_mass','body_inertia','geom_friction','cam_pos'])starts[k]=Array.from(m[k]);
  for(const k of ['qpos','ctrl','mocap_pos','mocap_quat'])starts[k]=Array.from(d[k]);
  const ctrl=new Float64Array(30000*14),qpos=new Float64Array(1500*m.nq);
  const images=[],lines=new Int16Array(30102);
  let count=0,branch=null,enabled=false,clock=0;
  function check(ok,msg){if(!ok)throw Error(msg)}
  function event(){
    const before=d.time;
    runner.step();
    if(runner.done)return;
    const {line}=runner.event,kind=keys.find(k=>i[k]===line);
    counts[kind]=(counts[kind]||0)+1;
    const p=task.detail().paired;
    check((kind==='step')===(d.time!==before),'Wrong integration line');
    check(p.stage===kind,'Mismatched trace');
    check(['score','timeout','invalid'].includes(kind)===(task.result()!==null),'Early result');
    check((kind==='see')===Boolean(p.pixels),'Wrong camera line');
    if(!branch&&p.branch){
      check(p.visits.includes(p.branch.line),'Branch chosen outside the active Python call');
      branch={...p.branch,at:p.steps};
    }
    if(kind==='request'||kind==='action'){
      check(Number.isInteger(p.line)&&p.line>=1&&/yield/.test(raw[p.line-1]),'Missing generator line '+p.line);
      check(runner.log.calls?.some(x=>x.path.includes('policy.send › policy')),'Untraced generator');
      if(enabled)lines[count++]=p.line;
    }
    if(kind==='see'){
      check(p.pixels.length===230400,'Frame dimensions');
      if(enabled){
        schedule.push([['head','wrist0','wrist1'].indexOf(p.which),p.steps]);
        images.push(p.pixels);
      }
    }
    if(kind==='step'&&enabled){
      check(++clock===p.steps,'Lost step');
      ctrl.set(d.ctrl,(clock-1)*14);
      if(!(clock%20))qpos.set(d.qpos,(clock/20-1)*m.nq);
    }
    for(const {path,n} of runner.log.calls??[])calls[path]=(calls[path]||0)+n;
    check(runner.count<30004,'Unbounded rollout');
    return [kind,runner.event.value,p.line,p.steps,p.visits.join(',')];
  }
  check(task.result()===null&&d.time===0,'Expected fresh start');
  for(let k=0;k<240;k++)seq.push(event());
  runner.reset();
  check(task.result()===null&&d.time===0&&task.detail().paired.at===null,'Reset');
  for(const x of [calls,counts])for(const key of Object.keys(x))delete x[key];
  branch=null;enabled=true;
  for(const prior of seq)check(JSON.stringify(prior)===JSON.stringify(event()),'Nondeterministic rewind');
  while(!runner.done)event();
  const result=task.result();
  check(Object.keys(calls).some(path=>path.includes('policy › ')),'Missing nested call');
  if(!result.error){
    check(counts.step===result.steps&&counts.ctrl===result.steps&&counts.action===result.steps,'Counts');
    check(counts.see===result.frames.reduce((a,b)=>a+b),'Frames');
  }
  const rgb=new Uint8Array(images.length*230400);
  images.forEach((im,n)=>rgb.set(im,n*230400));
  const binaries={rgb,lines:lines.slice(0,count),ctrl:ctrl.slice(0,clock*14),
    qpos:qpos.slice(0,Math.floor(clock/20)*m.nq)};
  const meta={...options,seed:task.detail().paired.seed,result,starts,schedule,branch,counts,calls,
    paths:Object.keys(calls).length,nq:m.nq,bytes:task.raw.length};
  task.dispose();
  return {binaries,meta};
}
try{
  const page=await browser.newPage(),base=new URL('lab/',root).href;
  await page.goto(base+'gerald/files.json');
  for(const [task,ids] of Object.entries(featured)){
    for(const layout of ids){
      if(filter!=='all'&&!filter.split(',').includes(String(layout)))continue;
      for(const name of revision?[revision]:['small','robust']){
        const options={task,layout,revision:name};
        const script='('+test.toString()+')('+JSON.stringify({base,options})+
          ').then(v=>postMessage(v,Object.values(v.binaries).map(x=>x.buffer)),e=>postMessage({error:e.message,stack:e.stack}))';
        const row=await page.evaluate(src=>new Promise((resolve,reject)=>{
          const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
          const worker=new Worker(url,{type:'module'});
          const timeout=setTimeout(()=>{worker.terminate();reject(Error('Timed out'))},150000);
          worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message))};
          worker.onmessage=({data:r})=>{
            clearTimeout(timeout);worker.terminate();URL.revokeObjectURL(url);
            if(r.error){reject(Error(r.error+' '+r.stack));return}
            for(const key of Object.keys(r.binaries)){
              const a=new Uint8Array(r.binaries[key].buffer);
              if(a.toBase64)r.binaries[key]=a.toBase64();
              else{
                let s='';
                for(let k=0;k<a.length;k+=32768)s+=String.fromCharCode(...a.subarray(k,k+32768));
                r.binaries[key]=btoa(s);
              }
            }
            resolve(r);
          };
        }),script);
        const prefix=join(out,layout+'-'+name);
        for(const [kind,value] of Object.entries(row.binaries))
          writeFileSync(prefix+'.'+kind,Buffer.from(value,'base64'));
        const info={...row.meta,browser:browser.version()};
        writeFileSync(prefix+'.json',JSON.stringify(info));
        const {result:r}=info;
        console.log(layout,name,task,r.success,r.steps,info.schedule.length,info.paths,info.branch?.name,r.error||'');
      }
    }
  }
}finally{await browser.close()}
