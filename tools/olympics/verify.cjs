// Probe the same worker runtime used in the gallery. No recorded states are
// supplied as inputs. The browser only receives each seed and the two programs.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const base=process.env.HP_BASE||'http://127.0.0.1:4325/';
const out=process.argv[2];
if(!out)throw Error('Pass a temporary result directory');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true});
 try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(new URL('lab/olympics/track.json',base).href);
  const workerCode=async function(root){
    const {init}=await import(root+'runtime.js'),{seeds}=await import(root+'files.js');
    const x=await init();
    for(const seed of seeds){
      const lanes=x.start(seed),records=[[],[]],freq=[0,0],steps=[0,0];
      for(let k=0;k<1751;k++){
        for(let i=0;i<2;i++){
          if(lanes[i].status.done)continue;
          const r=lanes[i]=x.step(i,true);
          if(r.data.blend==null||r.fired!==!!r.data.stance||r.ctrl.length!==43)throw Error('Missing policy snapshot');
          const n=r.calls['_physics_step:316'].mj_step;
          if(n>10||n!==r.calls['_physics_step:320'].post_substep||n!==r.calls['step:350']._physics_step||
            (!r.status.done&&n!==10))throw Error('Mismatched substeps');
          if(r.status.done&&!r.calls['finalize:384'].judge)throw Error('Missing official judge');
          if(!r.status.integrity)throw Error('Failed integrity test');
          records[i].push([...r.input,...r.ctrl]);
          steps[i]+=n;freq[i]++;
        }
        if(lanes.every(l=>l.status.done))break;
      }
      if(!lanes.every(l=>l.status.done))throw Error('Timeout');
      const status=lanes.map(l=>l.status);
      postMessage({seed,records,steps,freq,status});
    }
    postMessage(null);
  };
  await page.exposeFunction('record',row=>{
    const content=zlib.gzipSync(JSON.stringify(row),{level:1});
    fs.writeFileSync(path.join(out,row.seed+'.json.gz'),content);
    console.log(row.seed,...row.status.map(r=>r.judge??r.fouls.join('/')));
  });
  const script='('+workerCode.toString()+')('+JSON.stringify(new URL('lab/olympics/',base).href)+').catch(e=>postMessage({error:e.stack||String(e)}))';
  await page.evaluate(script=>new Promise((resolve,reject)=>{
    const w=new Worker(URL.createObjectURL(new Blob([script],{type:'text/javascript'})),{type:'module'});
    w.onmessage=async e=>{
     const row=e.data;
     if(!row){w.terminate();resolve();return}
     if(row.error){w.terminate();reject(Error(row.error));return}
     await window.record(row);
    };
    w.onerror=e=>reject(Error(e.message));
  }),script);
  fs.writeFileSync(path.join(out,'browser.txt'),browser.version());
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
