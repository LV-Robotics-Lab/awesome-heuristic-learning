import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=(process.env.BASE||'http://127.0.0.1:4325/')+'lab/lsy-safe4/';
const browser=await start();
try{
  const page=await browser.newPage();
  if(process.env.HL_RACE)await page.route('**/media/sources/lsy-safe4-*',r=>r.fulfill({
    path:join(process.env.HL_RACE,r.request().url().split('/lsy-safe4-').at(-1).replace('plans-','plans/'))}));
  await page.goto(root+'levels.js');
  const levels=await page.evaluate(async root=>{
    window.aircraft=(await import(root+'engine.js')).aircraft;
    window.controller=await (await import(root+'source.js')).load();
    return (await import(root+'levels.js')).levels;
  },root);
  const results=[];
  for(const seed of Object.keys(levels.starts))for(const plan of ['safe4','race6','ablate']){
    const ref=new Float32Array(new Uint8Array(readFileSync(join(process.argv[2],seed+'-'+plan+'.f32'))).buffer);
    const row=await page.evaluate(({seed,plan,r})=>{
      const flight=controller.run(seed,plan);
      const crossings=[],nativeCrossings=[],changes=[];
      let maskDiff=0,position=0,action=0,knots=0;
      for(let i=0;i<r.length/108;i++)if(r[i*108+55]>nativeCrossings.length)nativeCrossings.push(i+1);
      const bits=(v,k)=>r[108*v+k];
      const open=aircraft(seed);
      let physicsPosition=0,physicsDiff=0;
      for(let i=0;i<r.length/108;i++){
        const s=open.step(r.slice(i*108+17,i*108+33));
        const err=Math.max(...[...s.pos].map((v,k)=>Math.abs(v-bits(i,k))));
        if(!s.disabled&&!bits(i,56))physicsPosition=Math.max(physicsPosition,err);
        if(s.gates!==bits(i,53)||s.poles!==bits(i,54)||s.count!==bits(i,55)||!!s.disabled!==!!bits(i,56))physicsDiff++;
      }
      for(let i=0;i<1500;i++){
        const {s,d}=flight.next();
        const e=(p,j)=>Math.max(...[...p].map((v,k)=>Math.abs(v-bits(i,k+j))));
        if(i<r.length/108){
          if(!s.disabled&&!bits(i,56))position=Math.max(position,e(s.pos,0));
          action=Math.max(action,e(d.u,17));knots=Math.max(knots,e(d.knots,60));
          if(s.gates!==bits(i,53)||s.poles!==bits(i,54)||s.count!==bits(i,55)||!!s.disabled!==!!bits(i,56))maskDiff++;
        }
        if(s.count>crossings.length)crossings.push(i+1);
        if(i>0&&d.events.some(([line,,v])=>line===166&&v))changes.push(i+1);
        if(s.disabled)return {seed:+seed,plan,nativeSteps:r.length/108,steps:i+1,exit:s.disabled,
          nativeCrossings,crossings,maskDiff,position,action,knots,changes,physicsPosition,physicsDiff};
      }
      throw Error('Missing terminal signal');
    },{seed,plan,r:[...ref]});
    console.log(seed,plan,row.exit,row.nativeSteps,row.steps,row.position,row.knots,row.maskDiff);
    results.push(row);
  }
  writeFileSync(new URL('checks.json',import.meta.url),JSON.stringify({revision:levels.sha,results},null,2)+'\n');
  for(const row of results){
    assert.equal(row.physicsDiff,0);
    assert(row.physicsPosition<.0001);
    assert.equal(row.crossings.length,row.nativeCrossings.length);
    assert.equal(row.exit==='finish',row.nativeCrossings.length===5);
    assert(row.crossings.every((k,i)=>Math.abs(k-row.nativeCrossings[i])<=1));
    assert(Math.abs(row.steps-row.nativeSteps)<=1);
    assert(row.position<.05);
    if(!row.maskDiff)assert(row.position<.0001);
  }
}finally{await browser.close()}
