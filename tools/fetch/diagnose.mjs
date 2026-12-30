// QA only. Drive the XML model with fixed native commands, with no policy in
// the browser, to isolate the effects of the simulator and its JS wrapper.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {start} from './chrome.mjs';

const site=process.argv[2]||'http://127.0.0.1:8000/docs/';
const input=JSON.parse(readFileSync(process.argv[3],'utf8'));
const local=process.argv.includes('--local');
assert.equal(input.length,6);
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/physics-blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('physics-blank.html',site).href);
  const result=await page.evaluate(async({input,local})=>{
    const {default:init}=await import('./lab/vendor/mj42/init.js');
    const {world}=await import('./lab/fetch/world.js');
    const data=await fetch('./lab/vendor/mj42/mujoco.bin');
    const wasmBinary=await new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const w=await world(mj,'slide',new AbortController().signal,local);
    const maxError=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
    const rows=[];
    try{
      for(const {revision,seed,native,steps} of input){
        if(steps.length!==50)throw Error('Need all 50 commands');
        w.reset(seed-60000+1);
        const errors=[];
        for(const [command,object,qpos,qvel] of steps){
          const control=w.prepare(command);
          w.fingers(control);w.mocap(control);w.advance();w.callback();
          errors.push([maxError(qpos,w.data.qpos),maxError(qvel,w.data.qvel),maxError(object,w.object())]);
        }
        const gap=w.grade(w.observe()).gap;
        rows.push({revision,seed,native_mm:native*1000,wasm_mm:gap*1000,
          qpos_first:errors[0][0],qvel_first:errors[0][1],object_first:errors[0][2],
          first_object_error_above_1nm:errors.findIndex(e=>e[2]>1e-9)+1});
      }
    }finally{w.close()}
    return rows;
  },{input,local});
  console.table(result);
  assert.ok(result.every(row=>Number.isFinite(row.wasm_mm)&&row.qpos_first<1e-10&&row.qvel_first<1e-10&&row.object_first<1e-10));
  await page.close();
}finally{await browser.close()}
