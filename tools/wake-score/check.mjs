import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createRequire} from 'node:module';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('./',import.meta.url));
const flags=process.argv.slice(2);
const arg=k=>flags.includes(k)?flags[flags.indexOf(k)+1]:null;
const base=new URL(arg('--url')||'http://127.0.0.1:4307/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname),'Use a trusted local preview only');
const weights=arg('--model'),archive=arg('--archive');
assert.ok(weights,'Pass --model PATH/mandarin.weights');
const bytes=readFileSync(weights);
const digest=v=>createHash('sha256').update(v).digest('hex');
assert.equal(digest(bytes),'f4b827df9771e8daea440415c61aa416f4fe629d8d7406b687724d4c6affbb17');
assert.ok(!flags.includes('--save')||archive,'Updating evidence requires the entire test archive');
const cc=spawn(process.env.PYTHON||'python3',['-B',here+'native.py',weights,...archive?[archive]:[]],{
  stdio:['pipe','pipe','inherit'],env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'}
});
const messages=createInterface({input:cc.stdout,crlfDelay:Infinity})[Symbol.asyncIterator]();
async function message(){
  const m=await messages.next();assert.ok(!m.done,'Native check ended unexpectedly');
  return JSON.parse(m.value);
}
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser;
try{
  const native=await message();
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
    args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
      '--disable-component-update','--disable-gpu','--renderer-process-limit=1']});
  const page=await browser.newPage();
  const url=new URL('__local_wake_test.html',base).href;
  await page.route(url,r=>r.fulfill({body:'<!doctype html><title>Local comparison</title>',contentType:'text/html'}));
  await page.goto(url);
  const runtime=await page.evaluate(async b=>{
    const {init}=await import('./lab/wake-score/engine.js');
    const engine=await init(new AbortController().signal);
    const model=Uint8Array.from(b);
    window.compare=async (text,trace)=>{
      const raw=Uint8Array.fromBase64?Uint8Array.fromBase64(text):Uint8Array.from(atob(text),x=>x.charCodeAt(0));
      const samples=new Int16Array(raw.buffer);
      const {scores,state}=await engine.check({samples,cn:model});
      const stride=scores?16000:samples.length;
      const blocks=new Int32Array(state.reduce((n,a)=>n+a.length,0));
      let offset=0,stops=0,csteps=0;
      const selected=[];
      for(let i=0;i<state.length;i++){
        const rows=state[i];blocks.set(rows,offset);offset+=rows.length;
        if(!trace[i])continue;
        const x=samples.subarray(i*stride,i*stride+stride),info=[i];
        if(scores){
          for(const unit of [false,true]){
            const events=[];
            for(const e of await engine.run({samples:x,unit})){
              events.push([e.pos,e.kind,e.data.length,Math.min(...e.data),Math.max(...e.data)]);
              if(e.last&&e.data[0]!==scores[i][+unit])throw Error('Trace and expression differ');
              stops++;
            }
            info.push(events);
          }
        }
        let complete=0;
        for(const e of await engine.run({samples:x,cn:model})){
          csteps++;
          if(!e.complete)continue;
          const j=((e.head+63)&63)*16;
          const a=[+e.evaluated,e.raw,e.smooth,e.cooldown,+e.hit,e.head,e.filled,e.hop,e.histIndex,e.histCount,...e.mel.slice(j,j+16)];
          if(a.some((v,k)=>v!==rows[complete*26+k]))throw Error('C trace state differs at '+complete);
          complete++;
        }
        if(complete*26!==rows.length)throw Error('Trace frame count');
        selected.push(info);
      }
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',blocks)),v=>v.toString(16).padStart(2,'0')).join('');
      return {scores,cSha:hash,selected,stops,csteps};
    };
    const {python,numpy,intp}=engine.info;
    return {python,numpy,intp};
  },Array.from(bytes));
  const recordings=[],examples=[],synthetic=[];
  const totals={frames:0,scored:0,hitsOnGSC:0,cTraceStops:0,pythonTraceStops:0};
  const highest=[0,0];
  const ccProof=createHash('sha256');
  for(let index=0;;index++){
    cc.stdin.write('next\n');
    const msg=await message();
    if(msg===null)break;
    const seen=await page.evaluate(([data,trace])=>window.compare(data,trace),[msg.data,msg.records.map(x=>!!x.key)]);
    assert.equal(seen.cSha,msg.cSha,'C state differs in batch '+index);
    ccProof.update(Buffer.from(msg.cSha,'hex'));
    totals.cTraceStops+=seen.csteps;
    totals.pythonTraceStops+=seen.stops;
    for(const [i,...traces]of seen.selected){
      const expected=msg.records[i].events;
      if(!expected){assert.equal(traces.length,0);continue}
      assert.equal(traces.length,2);
      traces.forEach((rows,m)=>{
        assert.equal(rows.length,17);
        for(const [k,r]of rows.entries()){
          const ref=expected[m][k];
          assert.deepEqual(r.slice(0,3),ref.slice(0,3));
          for(const j of [3,4]){
            // arg(-x) may be represented by +π or -π depending on signed zero.
            if(r[1]==='phase')continue;
            assert.ok(Math.abs(ref[j]-r[j])<1e-7*Math.max(1,Math.abs(ref[j])),JSON.stringify([r,ref]));
          }
        }
      });
    }
    msg.records.forEach((r,i)=>{
      totals.frames+=r.frames;totals.scored+=r.steps;
      if(r.label==='synthetic'){
        const {key,frames,steps,hits,peak}=r;synthetic.push({key,frames,steps,hits,peak});
        return;
      }
      totals.hitsOnGSC+=r.hits.length;
      const web=seen.scores[i];
      for(let j=0;j<2;j++){
        const err=Math.abs(r.values[j]-web[j]);
        highest[j]=Math.max(highest[j],err);
        assert.ok(err<1e-8,JSON.stringify({path:r.path,err}));
      }
      recordings.push({path:r.path,isMarvin:r.label==='marvin',native:r.values,web});
      if(r.key)examples.push({key:r.key,scores:web,cnPeak:r.peak,cnHits:r.hits});
    });
    if(index%20===0)console.log('Checked',recordings.length,'test recordings');
  }
  assert.equal(examples.length,23);
  assert.equal(recordings.length,archive?4890:23);
  assert.deepEqual(synthetic.map(x=>x.hits),[[],[],[2200],[1900]]);
  function roc(k,j){
    const z=recordings.map(v=>[v.isMarvin,v[k][j]]),p=z.filter(v=>v[0]),n=z.filter(v=>!v[0]);
    const pairs=p.map(([,s])=>n.reduce((a,[,q])=>a+Number(q<s)+Number(q===s)/2,0));
    const value=pairs.reduce((a,b)=>a+b,0)/p.length/n.length;
    return {positive:p.length,negative:n.length,auc:value,
      falsePositiveCount:pairs.map(c=>n.length-c).sort((a,b)=>a-b)};
  }
  const rocResults=[0,1].map(j=>{
    const web=roc('web',j);
    assert.deepEqual(web,roc('native',j));return web;
  });
  const tsv='path\tlabel\thost_pcm\thost_unit\tchrome_pcm\tchrome_unit\n'+
    recordings.map(r=>[r.path,+r.isMarvin,...r.native,...r.web].join('\t')).join('\n')+'\n';
  const out={test:archive?'speech_commands_test_set_v0.02':'23 bundled GSC clips',native,
    browser:{chrome:browser.version(),...runtime},roc:{pcm:rocResults[0],unit:rocResults[1]},maxAbs:highest,
    totals,synthetic,hostAndBrowserStateBatchesSha256:ccProof.digest('hex'),tsvSha256:digest(tsv),
    examples:examples.sort((a,b)=>a.key.localeCompare(b.key,'en'))};
  console.log(JSON.stringify({...out,examples:examples.length},null,2));
  if(flags.includes('--save')){
    writeFileSync(here+'results.json',JSON.stringify(out,null,2)+'\n');
    writeFileSync(here+'scores.tsv.gz',gzipSync(tsv,{level:9}));
    writeFileSync(here+'../../docs/lab/wake-score/reference.json',JSON.stringify({
      roc:out.roc,examples:out.examples,synthetic:out.synthetic},null,2)+'\n');
  }
}finally{
  cc.stdin.end();
  cc.kill('SIGTERM');
  await browser?.close();
}
