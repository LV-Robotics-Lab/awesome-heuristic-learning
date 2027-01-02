import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const base=(process.env.BASE||'http://127.0.0.1:4325/')+'lab/nativepilot-so101/';
const scratch=resolve(process.argv[2]);
const browser=await start();
try{
  const page=await browser.newPage();
  await page.goto(base+'source/so101_policy.cpp.txt');
  const {rows,encoded,shape,count}=await page.evaluate(async root=>{
    const {load}=await import(root+'engine.js'),world=await load();
    const s=world.scene(),rows=[],packets=new Uint8Array(51*300*288);
    let offset=0;
    for(let k=1;k<=51;k++){
      const seed=k%51;world.begin(seed,seed>0);
      for(let i=0;i<300;i++){
        const events=world.tick(),end=events.at(-1);
        if(events.some(e=>e.pos===20)){packets.set(world.packet(),offset);offset+=288}
        if(end.last){rows.push([seed,Number(end.pos===24),...end.v]);break}
      }
    }
    let str='';
    for(let i=0;i<offset;i+=8192)str+=String.fromCharCode(...packets.subarray(i,Math.min(offset,i+8192)));
    return {rows,encoded:btoa(str),count:offset/288,shape:[s.n,s.meshes.length,s.parts.length]};
  },base);
  assert.deepEqual(shape,[9,13,21]);
  const file=join(scratch,'packets.bin');
  writeFileSync(file,Buffer.from(encoded,'base64'));
  const observations=JSON.parse(execFileSync(join(scratch,'reference'),[file]));
  const read=name=>readFileSync(join(scratch,name+'.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
  const native=read('reference'),optimized=read('default');
  const failures=a=>a.filter(row=>row[0]&&!row[1]).map(row=>row[0]);
  const mismatches=a=>a.filter(([id,pass],i)=>id!==rows[i][0]||pass!==rows[i][1]).map(r=>r[0]);
  const results={source:'bbeaa73ec39a6f04b05d315222262e5495fe7ced',model:'141aea7bcac2744d92998e30268c413202a56f96',
    randomizedSeeds:50,browserFailed:failures(rows),nativeNoContractFailed:failures(native),nativeDefaultFailed:failures(optimized),
    verdictMismatches:mismatches(native),defaultMismatches:mismatches(optimized),observationsIncludingFixed:observations};
  console.log(results);
  writeFileSync(new URL('checks.json',import.meta.url),JSON.stringify({...results,
    fields:['seed','success','maxHeightMm','offsetMm','speedMps','seconds'],
    episodes:rows.map((row,i)=>({browser:row,nativeNoContract:native[i],nativeDefault:optimized[i]}))},null,2)+'\n');
  assert.equal(rows.length,51);assert.equal(count,observations.decisions);
  assert.deepEqual(results.verdictMismatches,[]);assert.equal(observations.transitionMismatches,0);
  assert(observations.maxTargetErrorRad<.0001);
}finally{await browser.close()}
