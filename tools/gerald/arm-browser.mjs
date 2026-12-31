// Run one new worker per trial. The only input columns are the plan row,
// colour and program. The browser loads the same assets as the gallery.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [root,file,lo='0',hi='Infinity']=process.argv.slice(2);
if(!file)throw Error('Provide the gallery root URL and the native trial CSV');
const base=new URL('lab/',root).href;
const rows=readFileSync(file,'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(','));
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
async function trial({base,layout,arm,revision}){
  const [{Runner},{load},{settings},{default:init},r]=await Promise.all([
    import(base+'runner.js'),import(base+'gerald/index.js'),import(base+'gerald/trials.js'),
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),options=settings(new URLSearchParams({layout,arm,revision}));
  if(options.layout!==layout||options.arm!==arm||revision!==options.revision)throw Error('URL mismatch');
  const task=await load({mj,options});
  const runner=new Runner(task);
  let wrist=null,branch=null,emitted=0,seen=0;
  const schedule=[];
  while(!runner.done){
    runner.step();
    if(runner.done)break;
    const line=runner.event.line;
    if(line===task.indices.grasp||line===task.indices.see||line===task.indices.action){
      const p=task.detail().paired;
      if(p.branch)branch=p.branch;
      if(line===task.indices.see){
        if(!p.pixels)throw Error('Missing camera frame');
        schedule.push(p.which+'@'+p.at);seen++;
      }
      if(line===task.indices.action)emitted++;
      if(line===task.indices.grasp){
        if(wrist||p.which!=='wrist0'||!p.wrist)throw Error('Unexpected grasp');
        const {rgb,...info}=p.wrist;
        wrist=info;
        let count=0,bright=0;
        for(let i=0;i<320*240;i++)if(rgb[i*3]>120){
          bright++;
          if(revision==='robust'||i<179*320||Math.abs(i%320-159.5)<70)count++;
        }
        if(count!==wrist.count||bright!==wrist.bright||wrist.masked!==(revision==='masked'))
          throw Error('Camera pixels disagree with the program');
      }
    }
  }
  const result=task.result(),{seed}=task.detail().paired;
  if(!result.error){
    if(result.steps!==emitted||result.frames.reduce((a,b)=>a+b)!==seen)throw Error('Trace mismatch');
    if(options.task==='airpods_insertion'&&branch?.name==='earbud'&&!wrist)throw Error('Missing earbud trace');
  }
  task.dispose();
  return [layout,options.task,seed,arm,revision,+result.success,result.steps,
    result.error||'',branch?.name||'',branch?.line||'',wrist?.bright??'',wrist?.count??'',
    ...[0,1].map(k=>wrist?.aim[k].toFixed(5)??''),schedule.join(' ')];
}

try{
  const page=await browser.newPage();
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  await page.goto(base+'gerald/files.json');
  console.error('Chrome',browser.version());
  console.log('layout,task,seed,arm,revision,ok,steps,error,branch,line,bright,selected,x_mm,y_mm,images');
  for(let i=+lo;i<Math.min(+hi,rows.length);i++){
    const [layout,task,seed,arm,revision]=rows[i];
    const src='('+trial.toString()+')('+JSON.stringify({base,layout,arm,revision})+
      ').then(r=>postMessage({r}),e=>postMessage({error:String(e),stack:e.stack}))';
    const result=await page.evaluate(script=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
      const worker=new Worker(url,{type:'module'});
      const timeout=setTimeout(()=>{end();reject(Error('Timed out'))},150000);
      function end(){clearTimeout(timeout);worker.terminate();URL.revokeObjectURL(url)}
      worker.onerror=e=>{end();reject(Error(e.message))};
      worker.onmessage=({data})=>{end();if(data.error)reject(Error(data.error+' '+data.stack));else resolve(data.r)};
    }),src);
    if(task!==result[1]||seed!==result[2])throw Error('Seed mismatch at '+layout);
    console.log(result.join(','));
    if((i+1)%20===0)console.error(i+1,layout,new Date().toISOString());
  }
}finally{await browser.close()}
