// Run the actual browser task and line scheduler in one worker at a time.
// No recorded outcomes or reference actions are loaded by that worker.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4198/';
const output=process.env.CAPTURE;
const hash=x=>createHash('sha256').update(x).digest('hex');
const args=process.argv.slice(2);
const commands=args.length?args:['push:final:2','push:seed:2','push:w:2','push:seed:2:unit',
  'jepa:final:1','pen:final:1','cube:final:1','airpods:final:1'];
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const page=await browser.newPage({serviceWorkers:'block'});

async function run({base,task,revision,lo,hi,shift,capture}){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const root=base+'lab/';
  const [{default:init},{load},{Runner},bin]=await Promise.all([
    import(root+'vendor/mj42/init.js'),import(root+'gain/index.js'),import(root+'runner.js'),
    fetch(root+'vendor/mj42/mujoco.bin')
  ]);
  const wasmBinary=await new Response(bin.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  const options={task,layout:lo,shift,revision};
  const app=await load({mj,options}),runner=new Runner(app);
  try{
    for(let layout=lo;layout<=hi;layout++){
      runner.reset(layout);
      const artifacts=[],actions=[],t0=app.data.time;
      let moves=0,checks=0,n=0,physical=0,pushed=0,photos=0;
      const calls={},visit=Array(app.lines.length).fill(0);
      let lastQ=Array.from(app.data.qpos);
      check(!app.result()&&!app.detail().gain.reads,'Leaked state on reset');
      while(!runner.done){
        const before=app.data.time;
        if(!runner.next())continue;
        if(++n>20000)throw Error('No verdict');
        const {line}=runner.event;
        const pose=line===3;
        check(Math.abs((app.data.time-before)-(pose?.01:0))<1e-10,'Clock outside physics');
        if(line===0)moves++;
        if(line===app.lines.length-2)checks++;
        if(pose)physical++;
        if(line!==app.lines.length-1)check(!app.result(),'Leaked verdict');
        visit[line]++;
        if(layout===lo||capture){
          const g=app.detail().gain;
          const e=runner.ops.at(-1);
          for(const {path,n} of e.calls||[])calls[path]=(calls[path]||0)+n;
          check(e.line===line&&g.lines.length,'Missing trace');
          if(['limit','set','physics','poses'].includes(g.op)){
            const expected={limit:-32,set:-35,physics:-36,poses:-38}[g.op];
            check(g.line===expected&&g.lines.includes(g.line),'Suspended evaluator line '+g.op+' '+g.line);
          }
          if(pose){
            check(g.op==='physics'&&g.lines.includes(-36),'Physics call line');
            check(e.calls.some(x=>x.path.endsWith('trial › step › mj_step')),'Physics call');
            lastQ=Array.from(app.data.qpos);
          }else check(lastQ.every((v,i)=>v===app.data.qpos[i]),'Moved outside physics');
          if(line===0){
            check(g.line>0&&g.target.length===16&&g.lines.includes(g.line),'Python target '+JSON.stringify([moves,g.line,g.lines,g.target?.length,e.calls?.slice(-6)]));
            if(capture)actions.push(g.target);
          }
          if(line===2){
            check(g.lines.includes(-34),'Control assignment');
            if(g.active)pushed++;
          }
          if(g.shot){
            const {at,name,serial,rgb,before}=g.shot;
            check(serial===++photos,'Missing photo');
            check(rgb.length===(['cube','airpods'].includes(task)?960*720:640*480)*3,'Image dimensions');
            if(capture){
              check(before.length===rgb.length,'Image before photometry');
              // Uint8ClampedArray implements ties-to-even over [0,255].
              const lut=new Uint8ClampedArray(768);
              for(let j=0;j<768;j++)lut[j]=g.gains[j%3]*Math.floor(j/3);
              for(let j=0;j<rgb.length;j++)check(rgb[j]===lut[3*before[j]+j%3],'Gain mismatch');
              artifacts.push({at,name,data:rgb.toBase64()});
            }
          }
        }
      }
      const r=app.result();
      check(r&&typeof r.passed==='boolean','Missing result');
      if(!r.error){
        check(r.steps===moves,'Move count');
        check(checks===(task==='pen'?25:10),'Check count');
        check(physical===5*(moves+checks),'Physical clock');
        check(r.passed===r.last10.every(Boolean),'Scoring mismatch');
        check(Math.abs(app.data.time-t0-(moves+checks)*.05)<1e-9,'Total time');
        if(layout===lo||capture){
          check(photos===r.shots.length,'Camera count');
          check(pushed===(task==='push'?1:0),'Push count');
        }
      }
      const row={task,revision,layout,shift,seed:r.seed,steps:r.steps,passed:r.passed,error:r.error,
        gains:r.gains,push:r.push,at:r.at,jump_mm:r.jump_mm,shots:r.shots,peak:r.peak,last10:r.last10};
      postMessage({row,trace:layout===lo?{calls,visit}:null,
        evidence:capture?{artifacts,actions,initial:r.raw_start,end:r.end}:null});
    }
  }finally{app.dispose()}
}

try{
  if(process.env.GAIN_ROOT&&process.env.ACT_ROOT){
    assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));
    const files=['arena.py','seed.py','round1/winner.py','heldout/policy.py','heldout/manifest.json'];
    for(const f of files)await page.route(base+'media/sources/gain/'+f,async r=>
      r.fulfill({body:await readFile(resolve(process.env.GAIN_ROOT,f))}));
    for(const f of ['jepa.xml','pen.xml','airpods.xml','cube.xml'])await page.route(base+'media/sources/kori/'+f,
      async r=>r.fulfill({body:await readFile(resolve(process.env.ACT_ROOT,'sim',f))}));
  }
  if(process.env.NETWORK)await page.route(base+'media/sources/**',r=>r.fulfill({status:404,body:''}));
  await page.goto(base+'lab/gain/index.js');
  if(output)await mkdir(output,{recursive:true});
  await page.exposeFunction('save',async ({row,evidence,trace})=>{
    if(output&&evidence){
      const stem=[row.task,row.revision,row.layout,row.shift].join('-');
      const dir=resolve(output,stem);
      await mkdir(dir);
      for(const {at,name,data} of evidence.artifacts){
        assert.ok(['head','Lwrist','Rwrist'].includes(name)&&Number.isSafeInteger(at));
        await writeFile(resolve(dir,at+'-'+name+'.rgb'),Buffer.from(data,'base64'));
      }
      const {actions,initial,end}=evidence;
      await writeFile(resolve(dir,'trial.json'),JSON.stringify({row,actions,initial,end,trace}));
      row.targets_sha256=hash(JSON.stringify(actions));
    }
    console.log(JSON.stringify({chrome:browser.version(),...row}));
  });
  for(const command of commands){
    const [task,revision,span,shift='heldout']=command.split(':');
    const [lo,hi=lo]=span.split('-').map(Number);
    assert.ok(1<=lo&&lo<=hi&&hi<=1000&&Number.isInteger(lo)&&Number.isInteger(hi));
    assert.ok(['jepa','push','cube','pen','airpods'].includes(task));
    const options={base,task,revision,lo,hi,shift,capture:!!output};
    await page.evaluate(async ({script,options})=>{
      const text='('+script+')('+JSON.stringify(options)+').then(()=>postMessage({done:true}),e=>postMessage({error:String(e),stack:e.stack}))';
      const url=URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
      const worker=new Worker(url,{type:'module'});
      try{
        await new Promise((resolve,reject)=>{
          let tail=Promise.resolve();
          worker.onerror=e=>reject(Error(e.message));
          worker.onmessage=({data})=>{
            if(data.error)return reject(Error(data.error+'\n'+data.stack));
            if(data.done)return tail.then(resolve,reject);
            tail=tail.then(()=>globalThis.save(data));
          };
        });
      }finally{worker.terminate();URL.revokeObjectURL(url)}
    },{script:run.toString(),options});
  }
}finally{await browser.close()}
