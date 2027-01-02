import {start} from '../nero/chrome.mjs';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const commit='1eee18e784b768a96a762386da5f245502f4fa72';
const expected={};
const src=execFileSync('git',['-C',process.argv[2],'show',commit+':data/V/paths.csv.gz'],{maxBuffer:25000000});
for(const line of gunzipSync(src).toString('ascii').trim().split(/\r?\n/).slice(1)){
  const [seed,world,name,first,path]=line.split(',');
  const state=expected[name]??={hash:createHash('sha256'),streams:0};
  state.hash.update(first+path);
  state.streams++;
}
const browser=await start();
try{
  const page=await browser.newPage();
  await page.goto((process.env.BASE||'http://127.0.0.1:4325/')+'lab/kori-recommend/LICENSE.txt');
  const results=await page.evaluate(async()=>{
    const {engine,policies,worlds}=await import('./engine.js');
    const x=await engine(), paths={};
    for(const policy of policies){
      const panel=new Uint8Array(512*3*3073);
      let i=0;
      const clicks=[0,0,0];
      for(let seed=61000;seed<61512;seed++)for(const world of worlds){
        x.begin({seed,world,policy});
        const path=x.full();
        panel.set(path,i);
        for(let j=1;j<=3072;j++)clicks[worlds.indexOf(world)]+=path[j]>=57?1:0;
        i+=path.length;
      }
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',panel));
      paths[policy]={digest:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join(''),mean:clicks.map(n=>n/512)};
    }
    return paths;
  });
  for(const [policy,row] of Object.entries(results)){
    row.published=expected[policy].hash.digest('hex');
    row.exact=row.published===row.digest&&expected[policy].streams===1536;
    console.log(policy,row.exact,row.mean[2]);
  }
  const firstStream=await page.evaluate(async packed=>{
    const {engine,worlds,policies}=await import('./engine.js');
    const {ids}=await import('./guide.js');
    const x=await engine();
    const gzip=Uint8Array.from(atob(packed),x=>x.charCodeAt(0));
    const csv=await new Response(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    let index=0,maxAbs=0;
    const cols=[7,8,9,10,4,5,6,11,12,13];
    for(const line of csv.trim().split(/\r?\n/).slice(1)){
      const [seed,world,policy,t,g,a,r,...values]=line.split(',');
      if(+t===1)x.begin({seed:+seed,world,policy});
      const v=x.tick();
      if(v[0]!==+g||v[1]!==+a||v[2]!==+r||v[20]!==+values[10])throw Error('Trace disagreement '+line);
      for(let i=0;i<cols.length;i++)maxAbs=Math.max(maxAbs,Math.abs(v[cols[i]]-Number(values[i])));
      const route=ids(policy),stops=Array.from(v.slice(34,34+v[33]));
      if(stops.some(m=>!route.includes(m))||stops.at(-1)!==19)throw Error('Unknown stop '+line);
      index++;
    }
    if(index!==3072*worlds.length*policies.length||!(maxAbs<=5.1e-12))throw Error('Trace mismatch '+index+' / '+maxAbs);
    return {seed:61000,rows:index,maxAbs,fields:'w, score, value before feedback vs trace.csv.gz (12 significant digits)'};
  },execFileSync('git',['-C',process.argv[2],'show',commit+':data/V/trace.csv.gz'],{maxBuffer:12000000}).toString('base64'));
  console.log(firstStream);
  const summary={commit,firstStream,browser:browser.version(),scenarios:['stable','visible','hidden'],seeds:[61000,61511],decisions:512*3*17*3072,
    encoding:'SHA-256 over the ASCII initial default and 3,072 outcome/choice/next-default codes for each scenario in seed order. Means are clicks per stream in scenario order.',results};
  writeFileSync('verified.json',JSON.stringify(summary,null,2)+'\n');
  if(Object.values(results).some(x=>!x.exact))process.exitCode=1;
}finally{await browser.close()}
