// Run one browser and one trial at a time. Append only completed results.
// Start tools/preview.mjs first. No exported decisions or scores are inputs.
import {createRequire} from 'node:module';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {cases} from '../../docs/lab/motion/cases.js';
import {dynamic,methods} from '../../docs/lab/motion/options.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [base,path,limit]=process.argv.slice(2);
if(!base||!path)throw Error('Usage: node tools/motion/browser.mjs http://127.0.0.1:4292/ path.jsonl [limit]');
const keyOf=({key,twin,method})=>[key,twin,method].join('.');
const done=new Set(existsSync(path)?readFileSync(path,'utf8').split('\n').filter(Boolean).map(s=>keyOf(JSON.parse(s))):[]);
const queue=[];
for(const ref of [false,true])for(const [key,kind] of cases){
  for(const twin of dynamic(kind)?[0,1]:[0]){
    for(const method of ref?methods(kind).slice(1):methods(kind).slice(0,1)){
      const row={key,twin,method};
      if(!done.has(keyOf(row)))queue.push(row);
    }
  }
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const start=Date.now();
const page=await browser.newPage();
async function setup(){
  await page.goto(new URL('lab/motion/cases.js',base).href);
  await page.evaluate(async()=>{
    const base=new URL('../',location.href).href;
    const {Runner}=await import(base+'runner.js'),{load}=await import(base+'motion/index.js');
    const {settings}=await import(base+'motion/options.js');
    const {default:init}=await import(base+'vendor/mj42/init.js'),resp=await fetch(base+'vendor/mj42/mujoco.bin');
    const mj=await init({wasmBinary:await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()});
    const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
    window.measure=async({key,twin,method})=>{
      const options=settings(new URLSearchParams({layout:key,pair:twin,revision:method}));
      if(options.layout!==key||options.twin!==twin||options.method!==method)throw Error('Options changed');
      const task=await load({mj,options});
      try{
        const run=new Runner(task),counts=new Uint32Array(task.lines.length),{indices}=task;
        const seen=new Uint8Array(320*240*3*3);
        let photo;
        for(let k=0;k<30005&&!run.done;k++){
          while(run.next()){
            const line=run.event.line;
            counts[line]++;
            if(line===indices.capture||line===indices.photo){
              const {past,photo:rgb}=task.detail().motion.images;
              if(line===indices.capture)seen.set(past.at(-1),(past.length-1)*rgb.length);
              else photo=await sha(rgb);
            }
          }
        }
        const score=task.result();
        if(!run.done||score.error||counts[indices.step]!==score.steps||counts[indices.ctrl]!==score.steps||counts[indices.score]!==1)throw Error('Trace mismatch');
        const {positions,hit,truth,estimate,slots,cameras,checks}=task.diagnostic();
        if(cameras.length!==counts[indices.see]||slots.length!==counts[indices.slot])throw Error('Image count');
        const row={key,twin,method,photo,score,cameras,choices:slots};
        if(options.kind==='check'){
          if(checks.length!==counts[indices.monitor]||!checks.length)throw Error('Missing placement check');
          row.checks=checks;
        }
        if(positions.length){
          if(counts[indices.spring]!==240||counts[indices.predict]!==1||counts[indices.reveal]!==1||positions.length!==3)throw Error('Motion counts');
          Object.assign(row,{sensor:await sha(seen),positions:[...positions,truth],hit,estimate});
        }
        return row;
      }finally{task.dispose()}
    };
  });
}
try{
  console.log(browser.version(),queue.length,'remaining');
  let i=0;
  for(const o of queue.slice(0,limit?Number(limit):queue.length)){
    // Keep retired WebGL contexts and Wasm heaps bounded during the long pass.
    if(i%36===0)await setup();
    const row=await page.evaluate(async o=>window.measure(o),o);
    appendFileSync(path,JSON.stringify(row)+'\n');
    i++;done.add(keyOf(o));
    if(i<=3||i%20===0)console.log(done.size,keyOf(o),row.score.success,Math.round((Date.now()-start)/1000));
  }
  console.log('completed',done.size);
}finally{await browser.close()}
