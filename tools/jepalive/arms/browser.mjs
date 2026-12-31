// Run the public PiPER worker modules without a display clock. Only input IDs
// enter the worker. The reference tables are read by compare.py afterwards.
import {createRequire} from 'node:module';
import {appendFileSync, readFileSync,existsSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');

function worker(){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
    x=>x.toString(16).padStart(2,'0')).join('');
  onmessage=async({data:{root,mode,keys}})=>{
    try{
      const [{start},{CallLog}]=await Promise.all([import(root+'jepalive/run.js'),import(root+'calls.js')]);
      const run=await start({task:'jepa',revision:mode,seed:keys[0]},new AbortController().signal,en=>en);
      const log=new CallLog(),scene=run.scene;
      const raw=scene.apply.bind(scene);
      let actions;
      scene.apply=target=>{
        if(scene.tick<1208)actions.push(...target);
        raw(target);
      };
      for(const key of keys){
        if(key!==keys[0])await run.setLayout(key);
        const counts={},arms=[],calls={};
        actions=[];
        let op=0,fresh=0,seq='';
        const lines=run.code.code.split('\n');
        while(scene.ok===null){
          const it=run.tick();
          for(let x=log.next(it);!x.done;x=log.next(it)){
            const {kind,value}=x.value;
            counts[kind]=(counts[kind]||0)+1;
            const state=run.detail().piper;
            check(state.stage===kind&&value&&++op<8500,'Unexpected trace event');
            if(state.pixels){fresh++;check(kind==='look'&&state.pixels.length===230400,'Camera input')}
            if(kind==='arm'){
              const {letter,side,x}=state.hand;
              seq+=letter;
              check(side===1||side===-1,'Bad arm');
              check(state.visits.some(n=>/^ +s=/.test(lines[n-1])),'Source line for arm');
              check(log.calls.some(c=>c.path.includes('policy.run')),'Assignment not in run');
              check(x===null?side===('JE'.includes(letter)?-1:1):(x>0?1:-1)===side,'Wrong choice');
              arms.push(side>0?'R':'L');
            }
            if(kind==='step'){
              const steps=log.calls.filter(c=>c.path.endsWith(' › mj_step')).reduce((n,c)=>n+c.n,0);
              check(steps===20,'Missing MuJoCo step');
            }
            if(keys[0]===key)for(const {path,n} of log.calls||[])calls[path]=(calls[path]||0)+n;
          }
        }
        const result=scene.report();
        check(result.seed===key&&seq==='JEPA'&&fresh===1&&scene.tick===1233,'Incomplete trial');
        check(counts.act===1208&&counts.go===32&&counts.look===1&&counts.check===5&&
          counts.step===1233&&counts.verdict===1&&actions.length===1208*14,'Trace counts');
        const q=Int32Array.from(actions,v=>{
          const x=v*1e7,k=Math.floor(x);
          return x-k===.5?k+(k&1):Math.round(x);
        });
        const row={key,mode,ok:result.pass_trial,arms:arms.join(''),actions:await sha(q),
          rgb:await sha(run.image),holds:result.holds,mm:Object.values(result.end.error_mm),
          deg:Object.values(result.end.angle_deg),peaks:result.max_z_mm,
          warnings:result.warnings,counts};
        postMessage({row});
      }
      run.dispose();
      postMessage({done:true});
    }catch(e){postMessage({error:String(e.stack||e)})}
  };
}

const [base,file,limit='384',only='',layout='']=process.argv.slice(2);
if(!base||!file)throw Error('node browser.mjs base-url output.jsonl [layouts-per-version] [mode] [layout]');
const seen=new Set((existsSync(file)?readFileSync(file,'utf8'):'').split('\n').filter(Boolean).map(line=>{
  const {mode,key}=JSON.parse(line);return mode+'/'+key;
}));
const root=new URL('lab/',base).href;
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(root+'jepalive/scenes.json');
  const {variants,layouts}=await page.evaluate(async root=>{
    const {variants,layouts}=await import(root+'jepalive/arms.js');
    return {variants,layouts};
  },root);
  if(only&&!Object.hasOwn(variants,only))throw Error('Unknown variation');
  await page.exposeFunction('report',r=>appendFileSync(file,JSON.stringify(r)+'\n'));
  for(const mode of (only?[only]:['reset','fixed','side','reset_only'])){
    const keys=(layout?[layout]:layouts.slice(0,Number(limit))).filter(k=>!seen.has(mode+'/'+k));
    if(!keys.length)continue;
    await page.evaluate(({root,mode,keys,text})=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
      const w=new Worker(url,{type:'module'});
      let timer,pending=Promise.resolve();
      const finish=e=>{clearTimeout(timer);w.terminate();URL.revokeObjectURL(url);e?reject(e):resolve()};
      const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(Error('Unresponsive simulation')),150000)};
      w.onmessage=({data})=>{
        wait();
        if(data.error)return finish(Error(data.error));
        if(data.done)return pending.then(()=>finish(),finish);
        pending=pending.then(()=>window.report(data.row));
      };
      w.onerror=e=>finish(Error(e.message));
      wait();w.postMessage({root,mode,keys});
    }),{root,mode,keys,text:'('+worker.toString()+')()'});
  }
}finally{await browser.close()}
