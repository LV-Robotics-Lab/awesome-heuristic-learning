/** Real Pyodide and MuJoCo execution in Chrome. Native rows stay in Node. */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {launch} from './serve.mjs';

const [v1,v2,work,out,...keys]=process.argv.slice(2);
if(!out)throw Error('Usage: node compare.mjs initial final work checks.json [case…]');
const native=JSON.parse(readFileSync(resolve(work,'native.json'),'utf8'));
const chosen=keys.length?keys:Object.keys(native.runs);
function commands(buf){
  const hash=createHash('sha256');
  for(let i=45*8;i<buf.length;i+=45*8)hash.update(buf.subarray(i,i+6*8));
  return hash.digest('hex');
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields={control:[0,6],qpos:[6,19],qvel:[19,31],part_m:[31,34],rotation:[34,43],time:[44,45]};
const compare=(raw,bytes)=>{
  const n=45,rows=raw.length/8/n;
  const a=new Float64Array(raw.buffer,raw.byteOffset,raw.byteLength/8);
  const b=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/8);
  const worst={},at={};
  for(const [name,[lo,hi]] of Object.entries(fields)){
    let max=0,peak=0;
    for(let i=0;i<Math.min(a.length,b.length);i+=n)for(let j=i+lo;j<i+hi;j++){
      const d=Math.abs(a[j]-b[j]);assert(Number.isFinite(d));
      if(d>max){max=d;peak=i/n}
    }
    worst[name]=max;at[name]=peak;
  }
  let contacts=0,first=-1,both=0;
  for(let i=0;i<b.length;i+=n){
    if(a[i+43]!==b[i+43]){if(first<0)first=i/n;contacts++}
    if(i&&(b[i+43]&3)===3)both++;
  }
  return {rows,frames:b.length/n-1,worst,at,contacts,first,both};
};

await launch(v1,v2,async(page,origin,chrome)=>{
  await page.goto(origin+'/empty');
  const info=await page.evaluate(async opts=>{
    const [m,s]=await Promise.all([import('/lab/novak101/engine.js'),import('/lab/novak101/sources.js')]);
    const signal=new AbortController().signal,source=await s.originals(signal);
    await source.remote();
    if(source.missing().length)throw Error('Missing pinned source files');
    globalThis.app=await m.init(signal,source.files,opts);
    return app.info;
  },{mesh:false,review:!process.env.NV_LIVE,armDot:!process.env.NV_SCALAR_DOT,fast:!process.env.NV_SOFT});
  if(process.env.NV_LIVE)assert.equal(info.live,true,'Needs a JSPI-capable browser');
  const runs={},summary={},logged={published:0,nativeMatches:0,chromeMatches:0};
  const results={native:native.versions,chrome,environment:info,logged,summary,runs};
  for(const key of chosen){
    const [label,geometry,program]=key.split('-');
    const config={geometry,program,seed:parseInt(label),flip:label.endsWith('r')};
    const sample=await page.evaluate(async c=>{
      const raw=[],kinds={},paths=new Set(),stages={};
      let seq=0,tick=0,images,rgb,phase='',out,expect='',last=0,ulp=0;
      function check(value,why){if(!value)throw Error(why+' at '+seq)}
      const receive=e=>{
        check(!out&&e.idx===seq++,'Sequence mismatch');
        check(e.time>=last,'Time moved backwards');
        kinds[e.kind]=(kinds[e.kind]||0)+1;
        if(e.kind==='images'){images=e.digests;rgb=e.rgb}
        if(e.kind==='setup')ulp=e.ulp;
        if(e.kind==='command'){
          check(!expect&&e.pos===72&&e.tick===tick&&e.time===last,'Command timing');
          expect='step';
        }else if(e.kind==='step'){
          check(expect==='step'&&e.pos===73&&e.tick===++tick,'Command order');
          check(Math.abs(e.time-last-.02)<1e-10,'Ten 2 ms steps');
          check(e.calls.some(c=>c.path==='episode › mj_step'&&c.n===1),'Actual integration call');
          expect='peak';
        }else if(e.kind==='peak'){
          check(expect==='peak'&&e.tick===tick&&e.time===last,'Peak sampling');
          expect='';
        }else check(!expect,'Incomplete control cycle');
        if(e.kind==='setup'||e.kind==='step'){
          const stage=e.kind==='setup'?'park':e.stage;
          if(phase!==stage)stages[tick]=phase=stage;
        }
        check(e.owner&&e.file,'Source path missing');
        for(const entry of e.calls)paths.add(entry.path);
        if(e.last)out=e.result;
        last=e.time;
      };
      const capture=v=>raw.push(...v);
      if(app.info.live){
        const it=await app.run(c,capture);
        try{
          do{
            const step=await it.next();
            check(!step.done,'No result');receive(step.value);
          }while(!out);
        }finally{it.return()}
      }else await app.collect(c,receive,capture);
      check(out&&out.seed===c.seed&&expect==='','Incomplete result');
      check(kinds.box===4&&kinds.mask===(c.program==='v1'?2:6),'Missing perception stops');
      check(paths.has('episode › plan › locate › locate.box'),'Plan must re-read RGB');
      check(paths.has('episode › plan › Motion.move › ik › solve'),'Actual IK stack');
      const bytes=new Uint8Array(new Float64Array(raw).buffer);
      let encoded='';
      for(let i=0;i<bytes.length;i+=32768)encoded+=String.fromCharCode(...bytes.subarray(i,i+32768));
      return {out,stages,ulp,stops:seq,encoded:btoa(encoded),images,rgb};
    },config);
    const ref=native.runs[key],raw=readFileSync(resolve(work,key+'.bin'));
    assert.equal(createHash('sha256').update(raw).digest('hex'),ref.trace,key+' native samples');
    assert.equal(sample.rgb,ref.rgb,key+' exact RGB pair');
    const browser=Buffer.from(sample.encoded,'base64'),snapshot=compare(raw,browser);
    const controls={native:commands(raw),chrome:commands(browser)};
    const fields=Object.keys(ref.out).filter(k=>!equal(ref.out[k],sample.out[k]));
    const row={native:ref.out,chrome:sample.out,controls,ulp:sample.ulp,fields,stops:sample.stops,
      stagesMatch:equal(sample.stages,ref.stages),nativeBoth:ref.both,images:sample.images,rgb:sample.rgb,rgbMatches:sample.rgb===ref.rgb,...snapshot};
    if('matches' in ref){
      row.nativeMatchesPublication=ref.matches;
      row.chromeMatchesPublication=Object.keys(ref.published).every(k=>equal(ref.published[k],sample.out[k]));
      logged.published++;
      if(ref.matches)logged.nativeMatches++;
      if(row.chromeMatchesPublication)logged.chromeMatches++;
    }
    runs[key]=row;
    const s=summary[geometry+'-'+program]??={cases:0,nativePasses:0,chromePasses:0,sameVerdict:0,sameRecord:0,
      sameStageStarts:0,sameSteps:0,contactMismatches:0,steps:0,worst:{}};
    s.cases++;
    if(ref.out.passed)s.nativePasses++;
    if(sample.out.passed)s.chromePasses++;
    if(ref.out.passed===sample.out.passed)s.sameVerdict++;
    if(!fields.length)s.sameRecord++;
    if(row.stagesMatch)s.sameStageStarts++;
    if(snapshot.frames===ref.frames)s.sameSteps++;
    s.steps+=snapshot.frames;s.contactMismatches+=snapshot.contacts;
    for(const [f,d] of Object.entries(snapshot.worst)){
      if(!s.worst[f]||d>s.worst[f].error)s.worst[f]={error:d,key,step:snapshot.at[f]};
    }
    console.log(key,sample.out.passed?'PASS':'FAIL',sample.out.peak,'mm',fields.join(',')||'match');
    if(Object.keys(runs).length%10===0)writeFileSync(out,JSON.stringify(results)+'\n');
  }
  const pairs={n:0,native:0,chrome:0,rgb:0};
  for(const key of chosen){
    const [label,g,p]=key.split('-');
    if(g!=='v1')continue;
    const a=runs[key],b=runs[label+'-v2-'+p];
    if(!b)continue;
    pairs.n++;
    for(const platform of ['native','chrome']){
      if(a.controls[platform]===b.controls[platform])pairs[platform]++;
    }
    if(a.rgb===b.rgb)pairs.rgb++;
  }
  results.acrossGeometry=pairs;
  writeFileSync(out,JSON.stringify(results)+'\n');
  console.log(JSON.stringify({logged,pairs,summary}));
});
