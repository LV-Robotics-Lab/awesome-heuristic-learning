// Called by verify.py. Only file paths and aggregate checks cross the
// local control channel, with one row per 40 identical output samples.
// Copyright (c) 2026 Alex.Zhang for the reference program and its tests.
// SPDX-License-Identifier: LicenseRef-MITNC-1.0 — see LICENSE.txt.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
import {P,js,py,jsHash,pyHash} from '../../docs/lab/emg/original.js';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
assert.equal(hash(js),jsHash);
assert.equal(hash(py),pyHash);
assert.equal('P='+P.toString(),js);
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]);
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname));
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
async function compare({mode,offsets}){
  const {P,js,py,packed,jsHash,pyHash}=await import('./original.js');
  const {diagnostic,recordings,digest,CUT}=await import('./samples.js');
  const {fresh,tick,lines,scorer}=await import('./engine.js');
  const {Runner}=await import('../runner.js');
  const test=(ok,...args)=>{if(!ok)throw Error(JSON.stringify(args))};
  const hash=s=>digest(new TextEncoder().encode(s));
  test(await hash(js)===jsHash && await hash(py)===pyHash && 'P='+P.toString()===js);
  test(packed.length===80 && py.includes(packed));
  const [recording]=mode?[]:await recordings(document.querySelector('input').files[0]);
  test(mode||JSON.stringify(recording.starts)===JSON.stringify(offsets),'invalid start set',recording?.starts,offsets);
  const output=[];
  for(const offset of offsets){
    const {X,p,targets}=mode?diagnostic(mode):await recording.read(offset);
    const y=P(X,p),r=fresh({X,p}),evalRows=scorer(targets,p);
    const runner=new Runner({dt:.02,lines,tick:()=>tick(r)});
    test(y.length===10000,'shape');
    const copy=X.map((x,i)=>i<CUT?x:x.map(v=>v+9999)),changed=P(copy,p);
    let start=-1,score;
    for(let t=0;t<293;t++){
      const before=r.A;
      while(runner.next()){}
      const ops=runner.ops;
      test(r.t===t&&runner.sequence===t+1&&runner.done===(t===292),'tick',t);
      test(r.seen===Math.max(0,t-42)*40&&r.A>=before,'lag',t);
      test(ops.some(e=>e.line===6)===(t===43),'anchor',t);
      test(ops.some(e=>e.line===14)===(t>42),'emit',t);
      test(r.inputRange[1]===69+40*t && (t<43||r.inputRange[1]===1789+r.seen-40),'last index',t);
      test(ops.filter(e=>e.line===2 && e.calls?.[0].n===40 && e.calls[0].path==='tick › P › Math.abs').length===16,'sensor calls');
      if(t<43)continue;
      test(ops.filter(e=>e.line===11&&e.calls?.[0].path==='tick › P › joint › g'&&e.calls[1].path==='tick › P › joint › Math.exp').length===20,'map');
      test(ops.filter(e=>e.line===12&&e.calls?.[0].n===3).length===20,'weights');
      test(ops.some(e=>e.line===14&&e.calls?.[0].n===40),'push');
      for(let i=r.seen-40;i<r.seen;i++){
        test(r.O[i]===r.pose && y[i]===y[i-i%40],'40×');
        for(let j=0;j<20;j++){
          const z=y[i][j];
          if(!Number.isFinite(z)||!Object.is(r.pose[j],z))throw Error('JS mismatch '+[offset,i,j]);
          if(start<0&&z!==changed[i][j])start=i;
          if(!i&&z!==p[j])throw Error('initial pose');
        }
      }
      score=evalRows(r.O);
    }
    test(start<0||start>=4040,'future leak',start);
    const data=new Float64Array(250*20);
    for(let k=0;k<250;k++)data.set(r.O[40*k],k*20);
    const flat=new Uint8Array(data.buffer);
    const bytes=btoa(String.fromCharCode(...flat));
    output.push({offset,start,rows:r.O.length,score:score&&{count:score.count,mae:score.mae,static:score.static},bytes});
  }
  return output;
}
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const req=route.request();
    return new URL(req.url()).origin===base.origin&&req.method()==='GET'?route.continue():route.abort();
  });
  await page.goto(new URL('./lab/emg/LICENSE.txt',base).href);
  await page.evaluate(()=>document.body.replaceChildren(Object.assign(document.createElement('input'),{type:'file'})));
  for await(const line of createInterface({input:process.stdin})){
    const {file,mode,offsets}=JSON.parse(line);
    if(file)await page.locator('input').setInputFiles(file);
    const records=await page.evaluate(compare,{mode,offsets});
    await page.locator('input').setInputFiles([]);
    process.stdout.write(JSON.stringify({records,version:browser.version()})+'\n');
  }
}finally{await browser.close()}
