// Real Chrome / worker-compatible Runner. Expected values never enter load().
import {inflateSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,folder,out,limit]=process.argv.slice(2);
const refs=readFileSync(join(folder,'reference.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync',
  '--disable-component-update','--no-first-run','--renderer-process-limit=1','--num-raster-threads=1']});
try{
  console.log('Chrome',browser.version());
  const page=await browser.newPage();
  await page.route('**/hl15-test.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>RGB validation</title>'}));
  await page.goto(new URL('hl15-test.html',site).href);
  const reports=[];
  writeFileSync(out,'');
  // Compare all RGB channels. Only send nonidentical frames out of the page.
  await page.exposeFunction('different',shots=>shots.map((s,j)=>
    s[2]===refs[reports.length].shots[j]?.[2]?-1:j).filter(j=>j>=0));
  function colours(raw,k){
    const r=raw[k],g=raw[k+1],b=raw[k+2];
    return [r<70&&g>106&&b>180,r<60&&g>145&&b>92&&b<135,r>175&&g<78&&b<80,r>202&&g>166&&b<54,
      r>165&&g<78&&b>145,r<59&&g>160&&b<92,r>177||g>159||b>188].map(Number).join('');
  }
  const changes=[];
  await page.exposeFunction('measure',(j,encoded)=>{
    const [name,,digest]=refs[reports.length].shots[j];
    const src=inflateSync(readFileSync(join(folder,digest+'.z'))),dest=Buffer.from(encoded,'base64');
    assert.equal(src.length,dest.length);
    let channels=0,worst=0,labels=0,example=null;
    for(let p=0;p<src.length;p+=3){
      if(src[p]===dest[p]&&src[p+1]===dest[p+1]&&src[p+2]===dest[p+2])continue;
      for(let i=p;i<p+3;i++){
        const d=Math.abs(src[i]-dest[i]);
        if(d){channels++;worst=Math.max(worst,d)}
      }
      if(name==='top'&&colours(src,p)!==colours(dest,p))labels++;
      if(!example)example=[p/3,[...src.subarray(p,p+3)],[...dest.subarray(p,p+3)]];
    }
    changes.push({j,name,channels,worst,labels,example});
  });
  await page.exposeFunction('accept',(result,encoded)=>{
    const n=refs[reports.length],{task,index,actor}=n;
    assert.deepEqual([task,index,actor],[result.task,result.index,result.actor]);
    const expected=readFileSync(join(folder,task+'-'+index+'-'+actor+'.commands'));
    const actual=Buffer.from(encoded,'base64');
    const equalLength=expected.length===actual.length;
    let mm=0,rad=0;
    for(let j=0;j<Math.min(actual.length,expected.length);j+=8){
      const d=Math.abs(expected.readDoubleLE(j)-actual.readDoubleLE(j));
      if((j/8)%5===3)rad=Math.max(rad,d);else mm=Math.max(mm,d*1000);
    }
    const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
    const {shots,votes,decisions,calls,...base}=result;
    const sameSchedule=eq(shots.map(s=>s.slice(0,2)),n.shots.map(s=>s.slice(0,2)));
    function same(name){return shots.filter((s,j)=>(s[0]==='top')===name&&s[2]===n.shots[j]?.[2]).length}
    const correctDecisions=n.decisions.length===decisions.length&&n.decisions.every(([k,v],j)=>
      k===decisions[j][0]&&[v].flat().every((x,i)=>Math.abs(x-[decisions[j][1]].flat()[i])<1e-10));
    const top=shots.filter(s=>s[0]==='top').length;
    const report={...base,authorHash:n.authorHash,authorOK:n.authorOK,authorTime:n.authorTime,nativeOK:n.ok,nativeTime:n.time,
      nativeHash:n.actionHash,exactAuthor:n.authorOK===n.ok&&n.actionHash===n.authorHash&&n.authorTime===n.time,
      equalLength,mm,rad,sameSchedule,equalErrors:eq(result.errors,n.errors),equalGrasp:eq(result.arms,n.arms)&&eq(result.lifted,n.lifted),
      top,identicalTop:same(true),wrist:shots.length-top,identicalWrist:same(false),samples:votes.length*68,
      equalVotes:eq(votes,n.votes),decisions:decisions.length,correctDecisions,calls,
      equalMasks:changes.every(c=>!c.labels),equalRGB:!changes.length,changes:changes.splice(0)};
    report.ok=report.exactAuthor&&report.nativeOK===report.browserOK&&report.nativeTime===report.browserTime&&
      report.equalLength&&report.equalErrors&&report.equalGrasp&&mm<1e-7&&rad<1e-10&&report.equalVotes&&
      report.equalMasks&&sameSchedule&&correctDecisions&&report.traceOK;
    appendFileSync(out,JSON.stringify(report)+'\n');
    reports.push(report);
    console.log(reports.length,task,index,actor,report.ok?'agree':'DIFF',result.browserOK,result.browserTime,mm,rad);
  });
  await page.evaluate(async cases=>{
    const {default:init}=await import('./lab/vendor/mj42/init.js');
    const {load}=await import('./lab/hl15/index.js');
    const {Runner}=await import('./lab/runner.js');
    const response=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const digest=bytes=>crypto.subtle.digest('SHA-256',bytes).then(b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join(''));
    function pixels(im,id){
      const bytes=[];
      for(let k=-8;k<=8;k++){
        const h=k/8*(id?11:26)-64;
        const row=Math.trunc(72-122*(-.888*h-46.46)/(89.688-.46*h));
        const start=(row*192+94)*3;
        bytes.push(...im.slice(start,start+12));
      }
      return digest(new Uint8Array(bytes));
    }
    for(const {task,index,actor} of cases){
      const commands=[],decisions=[],frames=[],votes=[],calls={},images=[];
      let wrist,traceOK=true,ops=0,retries=0,search=0,adjusted=0;
      const api=await load({mj,zh:false,options:{task,index:index-1,actor},signal:new AbortController().signal,
        observe:{
          image(name,k,rgb){
            images.push(rgb.slice());frames.push(digest(rgb).then(hash=>[name,k,hash]));
            if(name!=='top')wrist=rgb.slice();
          },
          command(pair){commands.push(...pair[0],...pair[1])},
          decision(key,v,s){decisions.push([key,v]);if(s?.checked>1)search++}
        }});
      const runner=new Runner(api);
      try{
        while(!runner.done){
          if(!runner.next())continue;
          const event=runner.ops.at(-1),text=api.lines[event.line];
          ops++;
          traceOK&&=Boolean(event.owner&&text&&event.value===runner.values[event.line]&&api.guide.notes[event.line]);
          if(text.startsWith('visible =')){
            const v=api.detail().myjepa.votes;
            votes.push(pixels(wrist,v.id).then(hash=>[v.id,v.ok,hash]));
            traceOK&&=event.calls.some(c=>c.path.endsWith(' › present'));
            if(!v.ok)retries++;
          }
          if(text.startsWith('m = min(')){
            traceOK&&=event.owner.endsWith('choose_yaws')&&event.calls.some(c=>c.path.endsWith('margin › wrist6')&&c.n===99);
          }
          if(text.includes('n / 1.18'))adjusted++;
          for(const c of event.calls||[]){
            const f=c.path.split(' › ').at(-1);
            calls[f]=(calls[f]||0)+c.n;
          }
        }
        const {ok,errors,time,frames:motor,n,arms,lifted}=api.result();
        traceOK&&=calls.mj_step===(motor+40)*5&&n*10===commands.length&&(!search||calls.wrist6>0);
        const cmd=new Uint8Array(new Float64Array(commands).buffer);
        let raw='';
        for(let i=0;i<cmd.length;i+=8192)raw+=String.fromCharCode(...cmd.subarray(i,i+8192));
        const shots=await Promise.all(frames);
        for(const j of await window.different(shots)){
          const source=images[j],chunks=[];
          for(let k=0;k<source.length;k+=8192)chunks.push(String.fromCharCode(...source.subarray(k,k+8192)));
          await window.measure(j,btoa(chunks.join('')));
        }
        await window.accept({task,index,actor,browserOK:ok,errors,browserTime:+time.toFixed(3),motor,n,arms,lifted,
          shots,votes:await Promise.all(votes),decisions,calls,ops,traceOK,retries,search,adjusted},btoa(raw));
      }finally{api.dispose()}
    }
  },refs.slice(0,limit?Number(limit):refs.length).map(({task,index,actor})=>({task,index,actor})));
  assert.equal(reports.length,limit?Number(limit):refs.length);
  console.log('Matched',reports.filter(s=>s.ok).length,'of',reports.length);
  assert.ok(reports.every(r=>r.ok),'See JSONL for differences');
}finally{await browser.close()}
