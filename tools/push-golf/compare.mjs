// Node holds the reference. Only the variant, seed and advance signals reach Chrome.
import {launch,site} from './context.mjs';
import {createReadStream} from 'node:fs';
import {writeFile,readFile,mkdir,rename,appendFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const [src,out,one]=process.argv.slice(2);
if(!src||!out)throw Error('compare.mjs reference-directory output-directory [BYTES-FIRSTSEED]');
await mkdir(out,{recursive:true});
const native=JSON.parse(await readFile(join(src,'reference.json'),'utf8'));
const starts=['360-300000','257-300000','283-100000','283-300000','360-100000','257-100000'];
if(one)assert(starts.includes(one));
const {browser,page,errors}=await launch();
const began=performance.now();
async function start(n){
  return page.evaluate(async n=>{
    window.control?.terminate();
    const w=window.control=new Worker(new URL('worker.js?bytes='+n,location.href),{type:'module'});
    let epoch=0;
    function ask(command){
      return new Promise((resolve,reject)=>{
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data:d})=>{
          if(d.kind==='failure')reject(Error(d.message));
          else if(d.kind!=='progress')resolve(d);
        };
        w.postMessage({epoch,...command});
      });
    }
    const init=await ask({kind:'load'});
    const src=Object.fromEntries(init.source.map(s=>[s.name,s.body.split('\n')]));
    function test(x,error){if(!x)throw Error(error)}
    const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
    const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x)),
        b=>b.toString(16).padStart(2,'0')).join('');
    const state=n!==360,hold=n===283;
    const order=state?['read','pose',...(hold?['idle']:[]),...Array(6).fill('candidate'),'choose','clip']:
          ['read','mask','center','moment','axis','need','angle','rank','choose','clip'];
    const counts=window.counts={};
    window.run=async seed=>{
      epoch++;
      const observations=[],actions=[],states=[],outcomes=[];
      let ticks=0,visits=0,stay=0,push=0,step=0,first=0,last=null,raw=null;
      for(;;){
        const m=await ask(visits?{kind:'advance'}:{kind:'start',seed});
        test(m.epoch===epoch&&m.items.length===1,'generation');
        const [e]=m.items;
        const keys=e.events.map(o=>o.key);
        for(const op of e.events){
          const line=src[op.file]?.[op.line-1];
          test(op.path[0]==='episode'&&!!line?.trim(),'caller or source');
          if(op.span)test(op.span[0]>=0&&op.span[1]<=line.length&&op.span[1]>op.span[0],'empty span');
          if(op.key==='candidate')test(op.path.join('/')==='episode/play/<genexpr>','generator stack');
          if(['mask','angle','rank'].includes(op.key))
            test(op.path[1]==='play'&&line.slice(...op.span).startsWith(op.path.at(-1)+'('),'NumPy call');
          counts[op.key]=(counts[op.key]||0)+1;visits++;
        }
        if(e.kind==='invalid'){
          test(n===360&&same(order,keys)&&e.issued===step&&!e.state,'invalid observation');
          test(e.end?.invalid&&e.end.attempted===step+1&&e.end.steps===step&&!e.end.success,'reject');
          test(e.events.at(-1).invalid&&e.events.at(-1).key==='clip','non-finite clip');
          const mask=e.events.find(op=>op.key==='mask').data[0];
          const computed=[];
          for(let j=0;j<9216;j++)if(Math.max(...raw.subarray(j*3,j*3+3))<185)computed.push(j);
          test(same(mask,computed),'invalid mask');
          const invalid={seed,step,attempted:step+1,input:last,rgb:await hash(raw),
            pixels:mask,moment:e.events.find(op=>op.key==='moment').data,target:e.target};
          return {...e.end,first,visits,ticks,actions,states,outcomes,observations,push,stay,invalid,
                  frame:Array.from(raw)};
        }
        if(e.kind==='action'){
          test(same(order,keys),'operations '+keys.join(','));
          test(e.issued===step&&!e.state&&!e.end&&!e.pixels,'future data');
          test(same(e.events[0].data[0],last),'input at play()');
          const [index,xy]=e.events.at(-2).data;
          if(state){
            const rows=e.events.filter(op=>op.key==='candidate').map(op=>op.data);
            const winner=rows[index];
            if(index===-1){
              test(hold&&same(xy,last.slice(0,2)),'hold candidate');stay++;
            }else{
              test(same(xy,winner[4]),'state winner');
              if(winner[5])push++;
            }
            test((index===-1?-1:winner[2])===Math.min(hold?-1:Infinity,...rows.map(r=>r[2])),'min');
          }else{
            const [scores,selected,distances]=e.events.at(-3).data;
            test(distances.length===6&&index===selected&&index===scores.indexOf(Math.max(...scores)),'argmax');
            if(distances[index]<14)push++;
            const mask=e.events[1].data[0];
            let i=0;
            for(let p=0;p<9216;p++){
              const j=p*3;
              if(Math.max(raw[j],raw[j+1],raw[j+2])<185)test(mask[i++]===p,'mask pixel');
            }
            test(i===mask.length,'mask size');
          }
          test(same(e.target,e.events.at(-1).data[0])&&same(e.target,xy.map(v=>Math.min(512,Math.max(0,Math.fround(v))))),'target');
          actions.push(e.target);continue;
        }
        test(e.state.length===11&&e.obs.length===(state?5:2)&&keys.length===1,'world');
        test(e.obs[0]===e.state[0]&&e.obs[1]===e.state[1],'disc XY');
        states.push(e.state);
        last=e.obs;
        if(!state){
          raw=e.pixels;
          test(raw.length===96*96*3,'RGB');
          observations.push([...last,await hash(raw)]);
        }else{
          test(!e.pixels&&same(last.slice(2,4),e.state.slice(4,6))&&last[4]>=0&&last[4]<=2*Math.PI,'pose observation');
          observations.push(last);
        }
        if(e.kind==='reset'){
          test(e.issued===0&&!e.end&&!ticks&&keys[0]==='reset','reset');
          continue;
        }
        step++;ticks+=e.ticks;
        test(step<=300&&e.issued===step&&ticks===step*10&&keys[0]==='step','step order');
        test(e.terminated===(e.coverage>.95)&&e.truncated===(step===300),'Gym flags');
        test(same(actions.at(-1),e.events[0].data[0]),'command issued');
        if(!first&&e.terminated)first=step;
        test(e.first===first,'first success');
        outcomes.push([e.coverage,e.reward,e.terminated,e.truncated]);
        test(!!e.end===(e.truncated||!hold&&e.terminated),'finish time');
        if(e.end){
          test(e.end.steps===step&&e.end.seed===seed&&e.end.success===e.terminated,'terminal status');
          return {...e.end,first,visits,ticks,actions,states,outcomes,observations,push,stay};
        }
      }
    };
    return {...init.versions,pin:init.commit};
  },n);
}
const json=x=>JSON.stringify(x,null,2)+'\n';
const count=(a,f)=>a.filter(f).length;
const sum=(a,k)=>a.reduce((t,r)=>t+r[k],0);
const failed=(a,k)=>a.filter(r=>!r[k]).map(r=>r.seed);
function delta(a,b,j,k,eps=0){
  const limit=Math.min(a.length,b.length);
  let first=-1,max=0;
  for(let i=0;i<limit;i++){
    for(let p=j;p<k;p++){
      const x=a[i][p],y=b[i][p];
      if(x===y)continue;
      const dist=Math.abs(x-y);
      if(!Number.isFinite(dist))throw Error('Non-numeric delta');
      if(dist>max)max=dist;
      if(dist>eps&&first<0)first=i;
    }
  }
  return {first:first<0&&a.length!==b.length?limit:first,max};
}
function diff(a,b,n){
  if(n!==360)return '';
  for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i][2]!==b[i][2])return i;
  return a.length===b.length?-1:Math.min(a.length,b.length);
}
function measure(short,native,browser,author){
  const a=native,b=browser,n=a.n;
  const act=delta(a.actions,b.actions,0,2);
  const pose=delta(a.states,b.states,4,7,1e-9);
  const obs=delta(a.observations,b.observations,0,n===360?2:5,1e-9);
  const disc=delta(a.states,b.states,0,2,1e-9);
  const contacts=delta(a.states,b.states,10,11);
  const coverage=delta(a.outcomes,b.outcomes,0,1,1e-9),reward=delta(a.outcomes,b.outcomes,1,2,1e-9);
  return {
    bytes:n,split:short,seed:a.seed,invalidAt:b.invalid?.attempted||'',published:author?!author.failed.includes(a.seed):'',
    native:a.success,chrome:b.success,nativeSteps:a.steps,chromeSteps:b.steps,nativeFirst:a.first,chromeFirst:b.first,
    nativeFinal:a.outcomes.at(-1)[0],chromeFinal:b.outcomes.at(-1)[0],
    ticks:b.ticks,visits:b.visits,pushes:b.push,stays:b.stay,
    actionDiff:act.first,rgbDiff:diff(a.observations,b.observations,n),obsDiff:obs.first,discDiff:disc.first,
    poseDiff:pose.first,contactDiff:contacts.first,coverageDiff:coverage.first,
    maxAction:act.max,maxNumbers:obs.max,maxPose:pose.max,maxCoverage:coverage.max,maxReward:reward.max,
  };
}
try{
  await page.goto(new URL('lab/push-golf/bridge.py',site).href);
  const all=[],summary={pin:native.pin,native,chrome:browser.version(),groups:{}};
  for(const id of one?[one]:starts){
    const [n,lo]=id.split('-').map(Number);
    const versions=await start(n);
    assert.equal(versions.pin,native.pin);assert.equal(versions.bytes,n);
    const rows=[],invalid=[],srcfile=join(src,id+'.jsonl'),author=native.published[id];
    const tmp=join(out,id+'.partial');
    await writeFile(tmp,'');
    const stream=createInterface({input:createReadStream(srcfile,'utf8'),crlfDelay:Infinity});
    for await(const line of stream){
      const a=JSON.parse(line);
      if(!native.sample)assert.equal(a.seed,lo+rows.length);
      assert.equal(n,a.n);
      const b=await page.evaluate(seed=>window.run(seed),a.seed);
      if(b.invalid){
        invalid.push(b.invalid);
        await writeFile(join(out,'failure-'+id+'-'+b.seed+'.gz'),gzipSync(Buffer.from(b.frame)));
      }
      const row=measure(lo,a,b,author);
      rows.push(row);all.push(row);
      await appendFile(tmp,JSON.stringify(row)+'\n');
      if(rows.length%50===0||native.sample){
        console.log(id,rows.length,'seed',a.seed,'Chrome',failed(rows,'chrome'),'ΔAction',count(rows,r=>r.actionDiff>=0),
          'ΔSteps',count(rows,r=>r.nativeSteps!==r.chromeSteps),Math.round((performance.now()-began)/1000)+'s');
      }
    }
    if(!native.sample)assert.equal(rows.length,500);
    const data=summary.groups[id]={
      versions,episodes:rows.length,invalid,checks:await page.evaluate(()=>window.counts),
      published:native.sample?null:author||null,native:count(rows,r=>r.native),chrome:count(rows,r=>r.chrome),
      nativeEver:count(rows,r=>r.nativeFirst>0),chromeEver:count(rows,r=>r.chromeFirst>0),
      nativeFailed:failed(rows,'native'),chromeFailed:failed(rows,'chrome'),
      verdictMismatch:rows.filter(r=>r.native!==r.chrome).map(r=>r.seed),
      firstMismatch:rows.filter(r=>r.nativeFirst!==r.chromeFirst).map(r=>r.seed),
      nativeSteps:sum(rows,'nativeSteps'),chromeSteps:sum(rows,'chromeSteps'),
      ticks:sum(rows,'ticks'),operations:sum(rows,'visits'),push:sum(rows,'pushes'),stay:sum(rows,'stays'),
      allCommandMatches:count(rows,r=>r.actionDiff===-1),
      allRGBMatches:n===360?count(rows,r=>r.rgbDiff===-1):null,
      allContactMatches:count(rows,r=>r.contactDiff===-1),
      numericObservationMatches:count(rows,r=>r.obsDiff===-1),
      maxCoverageError:Math.max(...rows.map(r=>r.maxCoverage)),
      maxPoseError:Math.max(...rows.map(r=>r.maxPose)),
      maxActionError:Math.max(...rows.map(r=>r.maxAction))};
    await rename(tmp,join(out,id+'.jsonl'));
    console.log(id,JSON.stringify(data));
    await writeFile(join(out,'summary.json'),json(summary));
  }
  const fields=Object.keys(all[0]),csv=[fields.join(','),...all.map(r=>fields.map(k=>r[k]).join(','))];
  await writeFile(join(out,'results.csv'),csv.join('\n')+'\n');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
