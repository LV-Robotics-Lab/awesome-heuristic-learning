import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const work=process.argv[2];
const path=file=>join(work,file);
const expected=readFileSync(path('native.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(','));
const browser=await start();
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(240000);
  await page.goto((process.env.BASE||'http://127.0.0.1:4325/')+'lab/kori-metaworld/LICENSE.txt');
  const tasks=await page.evaluate(async()=>{
    const {load}=await import('./environment.js');
    window.suite=await load();return window.suite.tasks;
  });
  const results=[],different=[];
  for(const [task,c] of Object.entries(tasks)){
    const frames=readFileSync(path(task+'.f64'));
    await page.route('**/native.f64',route=>route.fulfill({contentType:'application/octet-stream',body:frames}),{times:1});
    const runs=await page.evaluate(async task=>{
      const {actor}=await import('./actor.js');
      const raw=new Float64Array(await (await fetch('./native.f64')).arrayBuffer());
      const env=await suite.open(task),cfg=suite.tasks[task];
      const rows=[];let cursor=0;
      for(const seed of cfg.seeds)for(const version of cfg.versions){
        const p=actor(task,version);env.reset(seed,version);
        let maxAction=0,maxReset=0,last,misses=0,largestHandDrift=0,largestObjectDrift=0,largestCommandDrift=0;
        for(let i=0;i<39;i++)maxReset=Math.max(maxReset,Math.abs(env.obs[i]-raw[cursor+i]));
        for(let i=0;i<500;i++){
          const action=p.act(raw.subarray(cursor,cursor+39));
          for(let j=0;j<4;j++)maxAction=Math.max(maxAction,Math.abs(action[j]-raw[cursor+39+j]));
          for(const [j,k] of [[0,3],[4,7]]){
            const drift=Math.hypot(...env.obs.slice(j,k).map((v,l)=>v-raw[cursor+j+l]));
            if(!j)largestHandDrift=Math.max(largestHandDrift,drift);
            else largestObjectDrift=Math.max(largestObjectDrift,drift);
          }
          last=env.tick();
          for(let j=0;j<4;j++)largestCommandDrift=Math.max(largestCommandDrift,Math.abs(last.action[j]-raw[cursor+39+j]));
          if(+last.pass!==raw[cursor+43])misses++;
          cursor+=44;
        }
        const flags=[+(last.first>0),last.first,+last.pass,+(last.streak>=50)];
        rows.push({seed,version,flags,maxAction,maxReset,misses,largestHandDrift,largestObjectDrift,largestCommandDrift});
      }
      if(cursor!==raw.length)throw Error('Invalid native reference');
      return rows;
    },task);
    for(const version of c.versions){
      const entries=runs.filter(r=>r.version===version),group={task,version,runs:entries.length,matchedToPublished:0,
        native:[0,0,0],chrome:[0,0,0],matched:0,firstMatched:0,stepDisagreements:0,maxAction:0,maxReset:0,largestHandDrift:0,largestObjectDrift:0,largestCommandDrift:0};
      for(const r of entries){
        const ref=expected.find(x=>x[0]===task&&x[1]===version&&+x[2]===r.seed);
        if(+ref[7]&&(ref[8]!=='True'||ref[9]==='False'))throw Error('Native mismatch '+ref);
        group.matchedToPublished+=+ref[7];
        const n=ref.slice(3,7).map(Number),b=r.flags;
        for(const [j,k] of [0,2,3].entries()){group.native[j]+=n[k];group.chrome[j]+=b[k]}
        if(n[1]===b[1])group.firstMatched++;
        if(n[0]===b[0]&&n[2]===b[2]&&n[3]===b[3])group.matched++;
        if(r.misses)different.push({task,version,seed:r.seed,native:n,chrome:b,steps:r.misses});
        group.maxAction=Math.max(group.maxAction,r.maxAction);
        group.maxReset=Math.max(group.maxReset,r.maxReset);
        for(const key of ['largestHandDrift','largestObjectDrift','largestCommandDrift'])group[key]=Math.max(group[key],r[key]);
        group.stepDisagreements+=r.misses;
      }
      console.log(task,version,entries.length,group.matched,group.firstMatched,group.stepDisagreements,group.maxAction,group.maxReset);
      results.push(group);
    }
  }
  const sum=k=>results.reduce((a,x)=>a+x[k],0);
  const report={commit:'1eee18e784b768a96a762386da5f245502f4fa72',metaworld:'3.1.1',mujoco:'3.3.0',browser:browser.version(),
    runs:sum('runs'),nativeMatchesPublished:sum('matchedToPublished'),outcomeTriplesMatched:sum('matched'),
    firstMatched:sum('firstMatched'),stepDisagreements:sum('stepDisagreements'),
    decisions:500*sum('runs'),maxActionOnNativeInputs:Math.max(...results.map(r=>r.maxAction)),
    metrics:['ever','final','last50'],differences:['ever','first','final','last50'],results,different};
  writeFileSync(path('verified.json'),JSON.stringify(report,null,2)+'\n');
  if(report.runs!==expected.length||report.runs!==896||report.nativeMatchesPublished!==704||report.maxActionOnNativeInputs!==0||report.results.some(g=>g.maxReset!==0))throw Error('Action or coverage mismatch');
}finally{await browser.close()}
