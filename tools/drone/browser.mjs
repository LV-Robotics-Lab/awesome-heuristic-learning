import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {start} from './chrome.mjs';

const [url,input,out,...args]=process.argv.slice(2);
const quick=args.includes('--quick');
const src=readFileSync(join(input,'native.csv'),'utf8').trim().split(/\r?\n/),fields=src.shift().split(',');
const records=new Map(src.map(line=>{
  const cells=line.split(','),row=Object.fromEntries(fields.map((key,i)=>[key,cells[i]]));
  return [row.seed+'-'+row.method,row];
}));
assert.equal(records.size,264);
const rows=[],seen=new Set(),flags=[];
const limits={position_m:1e-5,velocity_mps:1e-5,quaternion:1e-5,angular_rps:1e-4,rpm:.15,integral:1e-4,
  prev_angular_rps:1e-4,angle_command_rad:1e-5,thrust_N:1e-5,aim_m:1e-5,applied_rad:1e-5,applied_N:1e-5,force_N:1e-6};
function f32(buf){return new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4)}
const ranges={position_m:[0,3],velocity_mps:[3,6],quaternion:[6,10],angular_rps:[10,13],rpm:[13,17],
  integral:[17,20],prev_angular_rps:[20,23],angle_command_rad:[23,26],thrust_N:[26,27],aim_m:[27,30],
  applied_rad:[34,37],applied_N:[37,38],force_N:[38,41]};
function check({seed,method,exit,checkpoints,jump,bytes}){
  const key=seed+'-'+method,row=records.get(key);
  assert(row&&!seen.has(key));seen.add(key);
  const native=f32(readFileSync(join(input,key+'.f32'))),test=f32(Buffer.from(bytes,'base64'));
  const steps=test.length/41,events=checkpoints.map(x=>x.step).join(' ');
  if(row.panel!=='local'){
    assert.equal(row.pose_match,'1');assert.equal(row.layout_match,'1');
    assert.equal(row.gate_steps,row.reference_gate_steps);
    assert.equal(row.steps,row.reference_steps);
    assert.equal(row.crossings,row.reference_crossings);
    assert(Number(row.max_event_error_m)<1e-6);
  }
  assert.equal(native.length,41*Number(row.steps));
  const peak={};let masks=0;
  for(const [name,[from,to]] of Object.entries(ranges)){
    let max=0;
    for(let i=0;i<Math.min(native.length,test.length);i+=41){
      if(name==='position_m'&&(native[i+33]||test[i+33]))continue;
      for(let j=from;j<to;j++)max=Math.max(max,Math.abs(test[i+j]-native[i+j]));
    }
    peak['max_'+name]=max.toExponential(5);
  }
  for(let i=0;i<Math.min(native.length,test.length);i+=41){
    for(let k=30;k<34;k++)if(native[i+k]!==test[i+k])masks++;
  }
  const gates=checkpoints.length,inner=checkpoints.filter(x=>x.inner).length;
  const same=steps===Number(row.steps)&&events===row.gate_steps&&gates===Number(row.crossings);
  rows.push({...row,chrome_steps:steps,chrome_gates:gates,chrome_gate_steps:events,chrome_inner:inner,exit,jump:+jump,mask_diffs:masks,...peak});
  const excessive=Object.keys(ranges).some(k=>!(Number(peak['max_'+k])<limits[k]));
  if(!same||inner!==gates||masks||excessive){
    const msg=[key,row.steps,steps,exit,row.gate_steps,events,gates,inner,masks,peak.max_position_m,peak.max_aim_m];
    flags.push(msg);
    if(flags.length<15)console.log('Check',...msg);
  }
  if(quick||rows.length===1||rows.length%20===0||seed===701031)console.log(rows.length,seed,method,steps,gates,events,exit,peak.max_position_m);
}
const browser=await start();
try{
  console.log('Chrome',browser.version());
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.route('**/tools/drone/blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('tools/drone/blank.html',url).href);
  await page.exposeFunction('record',check);
  for(const method of ['live','fixed']){
    const report=await page.evaluate(params=>new Promise((resolve,reject)=>{
      const worker=new Worker('./probe.mjs',{type:'module'});
      let pending=Promise.resolve();
      worker.onerror=e=>{worker.terminate();reject(Error(e.message))};
      worker.onmessage=({data})=>{
        if(data.error){worker.terminate();reject(Error(data.error+'\n'+data.stack))}
        else if(data.done){worker.terminate();pending.then(()=>resolve(data),reject)}
        else pending=pending.then(()=>window.record(data)).catch(e=>{worker.terminate();reject(e)});
      };
      worker.postMessage(params);
    }),{method,quick});
    if(!quick)assert.deepEqual(report.missing,[]);
    console.log(method,report.decisions,'decisions',report.operations,'suspensions',report.breaks,'Python breakpoints',report.paths.length,'paths');
  }
  assert.equal(seen.size,quick?8:264);
  mkdirSync(out,{recursive:true});
  const headers=Object.keys(rows[0]);
  for(const [name,local] of [['results',false],['extra',true]]){
    const file=join(out,name+'.csv');
    const table=rows.filter(r=>(r.panel==='local')===local);
    if(!quick)assert.equal(table.length,local?112:152);
    writeFileSync(file,[headers,...table.map(row=>headers.map(key=>row[key]))].map(cells=>cells.join(',')).join('\n')+'\n');
  }
  console.log('Review flags',flags.length);
  for(const field of headers.filter(x=>x.startsWith('max_')))console.log(field,Math.max(...rows.map(r=>+r[field])));
  assert.deepEqual(flags,[]);
  await page.close();
}finally{await browser.close()}
