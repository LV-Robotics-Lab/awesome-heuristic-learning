// Compare the site's 19-byte factory and the delayed verification decoder
// against the frozen prediction digest on locally prepared, unbundled data.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {revision,create,decode} from '../../docs/lab/rps/core.js';

const [, , upstream,data,base]=process.argv;
if(!base||!data||!upstream)throw Error('Use replay.mjs UPSTREAM DATA_DIRECTORY LOCAL_SITE_URL');
const site=new URL(base);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(site.hostname));
const {chromium}=createRequire(import.meta.url)('playwright');
const sha=x=>createHash('sha256').update(x).digest('hex');
const ref=name=>JSON.parse(read(resolve(upstream,'results',name+'.json')));
const lock=ref('frozen'),summary=ref('summary').cycle;
const fit=[],groups=new Set(),rows=[];
for(const name of ['fit.json','dev.json','test.json','transfer.json']){
  const file=read(resolve(data,name));
  assert.equal(sha(file),lock.data[name]);
  for(const [site,group,a,b] of JSON.parse(file)){
    if(name==='fit.json'||name==='dev.json'){
      groups.add(group);
      if(name==='fit.json')fit.push([site,a,b]);
    }else{
      assert.ok(!groups.has(group));
      rows.push([site,a,b]);
    }
  }
}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>new URL(route.request().url()).origin===site.origin?route.continue():route.abort());
  const root=new URL('lab/rps/',site).href;
  await page.goto(root+'core.js');
  const result=await page.evaluate(async({root,rows,fit})=>{
    const {create,decode,revision}=await import(root+'core.js');
    const raw=await (await fetch(root+'rps.bin')).arrayBuffer();
    if(raw.byteLength!==1)throw Error('Wrong model length');
    const byte=new Uint8Array(raw)[0];
    // Recover the one-byte parameter from training plays only. Enumerate all
    // valid six-bit values, run the decoder, and weight sites equally.
    const ranking=[];
    for(let w=0;w<64;w++){
      const labels=Array.from({length:5},(_,i)=>w>>i&3);
      if(labels.includes(3))continue;
      const hits=[0,0],totals=[0,0];
      for(const [site,a,b] of fit){
        let f=decode(w);
        const k=site==='v1'?0:1;
        for(let i=0;i+1<a.length;i++){
          if(a[i]==='x'||b[i]==='x'){f=decode(w);continue}
          const guess=f(+a[i]);
          if(a[i+1]==='x')continue;
          totals[k]++;hits[k]+=+(guess===+a[i+1]);
        }
      }
      const points=hits[0]*totals[1]+hits[1]*totals[0];
      ranking.push({w,labels,hits,points,score:points/(2*totals[0]*totals[1])});
    }
    ranking.sort((a,b)=>b.points-a.points||a.w-b.w);
    const sites={};
    let calls=0,resets=0;
    const digestInput=rows.map(([site,a,b])=>{
      if(a.length!==b.length)throw Error('Length mismatch');
      const s=sites[site]??={records:0,n:0,hit:0,n10:0,hit10:0,n30:0,hit30:0};
      s.records++;
      let guess=create(),verify=decode(byte);
      const out=new Int8Array(a.length).fill(-1);
      for(let i=0;i+1<a.length;i++){
        if(a[i]==='x'||b[i]==='x'){
          resets++;
          guess=create();verify=decode(byte);continue;
        }
        const call=guess(+a[i],+b[i]);
        calls++;
        if(call!==verify(+a[i]))throw Error('Decoder disagreed');
        if(a[i+1]==='x')continue;
        out[i+1]=call;
        const hit=Number(call===+a[i+1]);
        s.n++;s.hit+=hit;
        if(i+1<10){s.n10++;s.hit10+=hit}
        if(i+1<30){s.n30++;s.hit30+=hit}
      }
      return out.join('');
    }).join('|');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(digestInput));
    const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    return {revision,cycle:create.toString(),decoder:decode.toString(),byte,sha256,calls,resets,sites,ranking};
  },{root,rows,fit});
  assert.equal(result.revision,revision);
  assert.equal(result.cycle,create.toString());
  assert.equal(result.decoder,decode.toString());
  assert.equal(result.byte,36);
  assert.equal(result.sha256,ref('checks').cycle);
  const study=JSON.parse(read(resolve(upstream,'labs/dollar/fit.json')));
  const {ranking}=result;delete result.ranking;
  assert.deepEqual(ranking,study.ranking);
  assert.ok(ranking[0].points>ranking[1].points);
  assert.equal(ranking[0].w,result.byte);
  result.fit={records:fit.length,positions:study.counts.flat(2).reduce((x,y)=>x+y,0),
    candidates:64,valid:ranking.length,best:ranking[0],runnerUp:ranking[1]};
  for(const [id,r] of Object.entries(result.sites)){
    for(const field of ['hit','n','hit10','n10','hit30','n30'])assert.equal(r[field],summary.sites[id][field]);
  }
  function range(ids){
    let n=0,rate=0;
    for(const id of ids){
      const r=result.sites[id];
      n+=r.n;rate+=r.hit/r.n;
    }
    return {datasets:ids,n,rate:rate/ids.length};
  }
  const main=range(lock.main),transfer=range(lock.transfer),historical=range([lock.legacy]);
  for(const [field,r] of Object.entries({main,transfer}))assert.equal(r.rate,summary[field].rate);
  const scored=main.n+transfer.n+historical.n;
  assert.equal(scored,321040);
  console.log(JSON.stringify({browser:browser.version(),...result,records:rows.length,scored,main,transfer,historical},null,2));
}finally{await browser.close()}
