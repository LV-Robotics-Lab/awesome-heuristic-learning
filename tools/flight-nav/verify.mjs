// Re-run both the unmodified flight code and the probed variant on two runtimes.
// Only frame[10] (wall-clock microseconds) is excluded from equality checks.
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {endianness} from 'node:os';
import assert from 'node:assert/strict';
import {modes,setup} from '../../docs/lab/flight-nav/setup.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const here=dirname(fileURLToPath(import.meta.url)),pub=resolve(here,'../../docs/lab/flight-nav');
const [build,destination=resolve(here,'results.csv'),batch='all',offset='0']=process.argv.slice(2);
const dir=resolve(build),variants=['stock','trace'];
const cases=[];
for(const [k,mode] of modes.entries()){
  const maps=k<4?['pillars','walls','open','forest','maze']:k===4?['pillars','walls','forest']:['cave','rooms','office','pillar_hall','maze3d'];
  for(const [i,map] of maps.entries())for(const model of ['compact','perf']){
    cases.push({group:i?'maps':'default',mode,model,map});
  }
  if(k<2)for(const model of ['compact','perf'])for(const seed of [5,34,40,72]){
    cases.push({group:'traffic',mode,model,seed,map:'open',count:24,patrol:4,speed:6});
  }
}
const selected=cases.filter(e=>batch==='all'||e.group===batch).slice(+offset);
assert.equal(endianness(),'LE');
assert(selected.length);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const head=['set','task','model','map','seed','speed','movers','patrol','scene_equal','deltas_equal','native_ticks','chrome_ticks','native_status','chrome_status',
  'native_s','chrome_s','native_metric','chrome_metric','native_clearance_m','chrome_clearance_m','first_pose_difference','peak_offset_m','chrome_events','chrome_samples',
  'chrome_candidates','chrome_beam_steps','native_stock_sha256','native_trace_sha256','chrome_stock_sha256','chrome_trace_sha256'];
const lines=+offset?readFileSync(destination,'utf8').trim().split('\n'):[head.join(',')];
assert.equal(lines.length,+offset+1);
function runNative(cfg,v){
  const {status,stdout,stderr}=spawnSync(resolve(dir,'native',v,'native'),[],{
    cwd:resolve(dir,'native',v,'cpp'),input:cfg.task+JSON.stringify(cfg)+'\n',maxBuffer:192*1024*1024});
  if(status)throw Error('Native '+v+' '+status+' '+stderr);
  return stdout;
}
function unpack(bytes){
  let at=0;
  function read(){
    const n=bytes.readInt32LE(at),p=at+4;
    assert(n>=0&&p+n*4<=bytes.length);
    at=p+n*4;
    return bytes.subarray(p,at);
  }
  const scene=read(),fs=[],history=createHash('sha256');
  let gap=1e6;
  while(at<bytes.length){
    const data=read();
    const f=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
    assert.equal(f.length,117);
    fs.push(f);
    gap=Math.min(f[9],gap);
    const h=read();history.update(String(fs.length)+'-'+h.length+':');history.update(h);
  }
  return {scene,fs,gap,delta:history.digest('hex'),last:fs.at(-1)};
}
const base='http://127.0.0.1:20000/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--disable-gpu','--renderer-process-limit=1','--disable-extensions']});
try{
  console.log('Running',selected.length,'sessions in',browser.version());
  const page=await browser.newPage();
  let bytes;
  const src=JSON.parse(readFileSync(resolve(pub,'code.json')));
  const routes={'':'','setup.mjs':resolve(pub,'setup.mjs'),'code.json':resolve(pub,'code.json'),'forest.ply':resolve(pub,'forest.ply')};
  for(const v of variants)for(const file of ['flight.mjs','flight.bin']){
    routes[v+'/'+file]=resolve(v==='stock'?resolve(dir,'wasm','stock'):pub,file);
  }
  await page.route('**/*',r=>{
    const url=r.request().url();
    if(url===base)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Flight tests</title>'});
    if(url===base+'result'){
      bytes=r.request().postDataBuffer();
      return r.fulfill({status:204});
    }
    const path=routes[url.slice(base.length)];
    return url.startsWith(base)&&path?r.fulfill({path,contentType:url.endsWith('.mjs')?'text/javascript':'application/octet-stream'}):r.abort();
  });
  await page.goto(base);
  await page.evaluate(async()=>{
    const {init,record,advance,end}=await import('./setup.mjs');
    const {events}=await(await fetch('./code.json')).json();
    const tree=new Uint8Array(await(await fetch('./forest.ply')).arrayBuffer());
    window.run={};
    for(const v of ['stock','trace']){
      const factory=await import('./'+v+'/flight.mjs');
      const wasm=await factory.default({wasmBinary:await(await fetch('./'+v+'/flight.bin')).arrayBuffer()});
      wasm.FS.writeFile('tree.ply',tree);
      window.run[v]=async function(cfg){
        const blocks=[],ids=new Set();
        let stops=0,steps=0,paths=0,shots=0;
        function push(i){
          const b=record(wasm,i);
          if(i===0)b[10]=0;
          blocks.push(new Int32Array([b.length]),b);
          return b;
        }
        function test(ok,msg){if(!ok)throw Error(JSON.stringify(cfg)+' '+msg)}
        init(wasm,cfg);
        push(1);
        let tick=0;
        while(true){
          const f=push(0);
          push(2);
          if(v==='trace'){
            const trace=record(wasm,3),sim=record(wasm,9),cand=record(wasm,5);
            const count=sim.length/17,n=cand.length/5;
            test(Number.isInteger(count)&&Number.isInteger(n)&&trace.length%8===0,'record stride');
            let motors=0,rollouts=0,points=0;
            for(let j=0;j<trace.length;j+=8){
              const e=events[trace[j]],id=trace[j];
              ids.add(id);
              test(e&&trace[j+6]>=motors&&trace[j+7]>=rollouts,'invalid event marker');
              if(e.key==='plant'){
                const start=motors*17;
                test(trace[j+5]===sim[start],'actor');
                for(let k=1;k<=3;k++)test(trace[j+k]===sim[start+k],'step pose');
                motors++;
              }
              if(e.key==='mix')for(let k=0;k<4;k++)test(trace[j+1+k]===sim[motors*17+9+k],'motor output');
              if(e.key==='score'){
                const offset=rollouts*5;
                test(trace[j+1]===cand[offset]&&trace[j+2]===cand[offset+2]&&trace[j+4]===cand[offset+4],'candidate');
                test(points<cand[offset+1],'empty forecast');
                points=cand[offset+1];rollouts++;
              }
              if(['rays','localMap','grid','image','scan'].includes(e.key))shots++;
              test(trace[j+6]===motors&&trace[j+7]===rollouts,'cursor');
            }
            if(!tick){
              test(record(wasm,13).length===(cfg.task===1?8:4),'initial RPM');
              if(cfg.task===1)test(record(wasm,14).length===4,'target orientation');
            }
            if(f[19]&&cfg.task===0&&tick){
              const mv=record(wasm,12);
              test(mv.length===count*f[19]*2,'patrol steps');
              for(let j=0;j<f[19];j++)for(let k=0;k<2;k++){
                test(mv[(count-1)*f[19]*2+j*2+k]===f[20+j*4+k],'patrol center');
              }
            }
            if(count){
              for(let k=0;k<8;k++)test(sim[sim.length-16+k]===f[k],'tick '+tick+' final flight state '+k);
            }
            if(n)test(points*3===record(wasm,4).length,'candidate bounds');
            test(rollouts===n&&motors===count,'activity counts');
            if(tick)test(trace.length>0,'no events in tick');
            stops+=trace.length/8;steps+=count;paths+=n;
          }
          if(end(f,cfg))break;
          advance(wasm);
          test(++tick<24100,'tick limit');
        }
        await fetch('./result',{method:'POST',body:new Blob(blocks)});
        return {stops,steps,paths,shots,ids:[...ids]};
      };
    }
  });
  const observed=new Set();
  for(const e of selected){
    const cfg=setup(e);
    const ref=runNative(cfg,'stock'),instrumented=runNative(cfg,'trace');
    assert(ref.equals(instrumented),'Native probes affected simulation in '+JSON.stringify(e));
    const trace=[];
    for(const variant of variants){
      bytes=undefined;
      const stats=await page.evaluate(([cfg,v])=>window.run[v](cfg),[cfg,variant]);
      assert(bytes?.length);
      trace.push({bytes,stats});
    }
    assert(trace[0].bytes.equals(trace[1].bytes),'Chrome probes affected simulation in '+JSON.stringify(e));
    const a=unpack(ref),b=unpack(trace[1].bytes),sc=+a.scene.equals(b.scene);
    let first=-1,dist=0;
    for(let j=0;j<Math.min(a.fs.length,b.fs.length);j++){
      const x=a.fs[j],y=b.fs[j];
      if(first<0&&x.slice(0,8).some((q,k)=>q!==y[k]))first=j;
      dist=Math.max(dist,Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]));
    }
    const {stops,steps,paths,shots,ids}=trace[1].stats;
    for(const id of ids)observed.add(id);
    const row=[e.group,e.mode,e.model,e.map,cfg.seed,cfg.speed??'',cfg.policy<2&&cfg.task===0?cfg.dynamic_obstacles.count:'',
      cfg.policy<2&&cfg.task===0?cfg.dynamic_obstacles.speed_m_s:'',sc,+(a.delta===b.delta),a.fs.length-1,b.fs.length-1,a.last[11],b.last[11],
      a.last[8].toFixed(3),b.last[8].toFixed(3),a.last[15],b.last[15],a.gap,b.gap,first,dist,stops,steps,paths,shots,
      digest(ref),digest(instrumented),...trace.map(t=>digest(t.bytes))];
    assert.equal(row.length,head.length);
    lines.push(row.join(','));
    console.log(lines.length-1,row.slice(0,16).join(' '),row.slice(16,18).map(x=>x.toFixed(2)).join('/'),stops);
    writeFileSync(destination,lines.join('\n')+'\n');
  }
  console.log('Probes observed in this batch',observed.size,'/',src.events.length,
      src.events.filter((_,i)=>!observed.has(i)).map(e=>e.file+'#L'+e.line+' '+e.key));
}finally{
  await browser.close();
}
