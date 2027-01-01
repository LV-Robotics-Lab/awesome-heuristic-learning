// Serve pinned inputs on loopback. The dedicated worker receives only an environment,
// a test and a public seed. It has no access to the native or published verdicts.
import {local} from '../dyno/local.mjs';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const dest=resolve(process.argv[2]||'audit/chrome');
mkdirSync(dest,{recursive:true});
const exams=[
  ['walk','nominal'],['walk','slow'],['walk','heldout'],['walk','endurance'],
  ['sit_stand','sit_stand'],['ground_pick','ground_pick']
];
const tasks=[];
for(const env of (process.argv.length>3?process.argv.slice(3):['env_02','env_03','env_01','env_04','env_05','env_06'])){
  if(!/^env_0[1-6]$/.test(env))throw Error('Unknown environment');
  for(let seed=1000;seed<1010;seed++)for(const [job,test] of exams){
    if(!existsSync(`${dest}/${env}-${test}-${seed}.json`))tasks.push({env,job,test,seed});
  }
}
const {page,close,version}=await local([process.env.MICRODUCK_RL_DIR+'/src/mjlab_microduck/robot/microduck/assets']);
const start=Date.now();
let count=0;
try{
 await page.exposeFunction('collect',r=>{
   if(r.info){
     writeFileSync(dest+'/runtime.json',JSON.stringify({version,...r.info}));return;
   }
   const {env,test,seed}=tasks[count++];
   if(env!==r.env||test!==r.test||seed!==r.seed)throw Error('Unexpected record');
   writeFileSync(`${dest}/${env}-${test}-${seed}.json`,JSON.stringify(r));
   console.log(count,'/',tasks.length,env,test,seed,r.results.map(row=>row.verdict.passed?1:0).join('→'),Math.round((Date.now()-start)/100)/10);
 });
 await page.evaluate(async tasks=>new Promise((resolve,reject)=>{
  const js=`import {engine} from '${location.origin}/lab/microduck-repair/engine.js';
  import {files} from '${location.origin}/lab/microduck-repair/assets.js';
  import {pin} from '${location.origin}/lab/microduck-repair/pin.js';
  try{
    const meshes=new Map();
    for(const name of files)meshes.set(name,await(await fetch('${location.origin}/private/'+name)).arrayBuffer());
    const e=await engine(meshes);
    postMessage({info:{python:e.python,numpy:e.numpy,source:pin.sha}});
    for(const task of ${JSON.stringify(tasks)}){
      const {env,test,seed}=task,audit=seed===1000;
      const {first,catalog}=e.start({...task,trace:true,audit});
      if(JSON.stringify(first[0].pose)!==JSON.stringify(first[1].pose))throw Error('Different start');
      const results=first.map(x=>({calls:0,lines:0,steps:0,frames:0,t:0}));
      let firstPair=null;
      while(true){
        const out=e.next(8);catalog.push(...out.catalog);
        for(const pair of out.frames){
          if(!firstPair&&audit)firstPair=pair;
          pair.forEach((f,i)=>{
            if(!f)return;
            const r=results[i];
            if(f.verdict){
              if(f.verdict.error||Math.abs(f.verdict.end_t-r.t)>1e-10)throw Error('Invalid verdict');
              const {calls,lines,...rest}=f;Object.assign(r,rest);return;
            }
            if(f.ticks.length!==4||f.cmd.length!==15||Math.abs(f.obs.t-r.t)>1e-10)throw Error('Control clock');
            for(const x of f.ticks){
              if(Math.abs(x.pose.time-r.t-.005)>1e-10||!(x.lag>=3&&x.lag<=6))throw Error('Motor clock');
              r.t=x.pose.time;r.steps++;
            }
            const calls=f.calls.map(c=>catalog[c[2]]);
            if(!calls.some(([file,name])=>file==='controller'&&name==='step'))throw Error('Missing call');
            if(calls.filter(([,name])=>name==='MicroduckBamController.update').length!==4)throw Error('Missing BAM');
            r.calls+=f.calls.length;r.lines+=f.lines.length;r.frames++;
          });
        }
        if(out.done)break;
      }
      postMessage({...task,results,...(audit?{first,firstPair,catalog}:{})});
    }
    postMessage({done:true});
  }catch(err){postMessage({error:''+err+'\\n'+err.stack})}`;
  const w=new Worker(URL.createObjectURL(new Blob([js],{type:'text/javascript'})),{type:'module'});
  w.onerror=e=>reject(Error(e.message+' '+e.filename+' '+e.lineno));
  let pending=Promise.resolve();
  w.onmessage=({data:d})=>{
    if(d.error){reject(Error(d.error));return}
    if(d.done){pending.then(resolve,reject);return}
    pending=pending.then(()=>window.collect(d));
  };
 }),tasks);
 if(count!==tasks.length)throw Error('Incomplete audit');
}finally{await close()}
