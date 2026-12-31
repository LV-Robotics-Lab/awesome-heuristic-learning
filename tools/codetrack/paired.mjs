// Compare the locally generated reference and run both controllers on exactly
// the same stream of post-perturbation sensor values. Nothing is recorded
// beyond the final metrics and maximum absolute discrepancies.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import init from '../../docs/lab/vendor/mj42/init.js';
import {compile} from '../../docs/lab/g1recover/model.js';
import {verified} from '../../docs/lab/upstream.js';
import {files,constants} from '../../docs/lab/codetrack/source.js';
import {prepare} from '../../docs/lab/codetrack/motion.js';
import {scenario,environment,conditions,seeds} from '../../docs/lab/codetrack/conditions.js';
import {Episode} from '../../docs/lab/codetrack/episode.js';
import {Tracker} from '../../docs/lab/codetrack/controller.js';

const root=resolve(process.argv[2]);
const read=path=>fs.readFileSync(join(root,path));
const inputs={};
for(const [key,[name,size,digest]] of Object.entries(files)){
  const data=read(key==='dance'?'data/lafan1_g1/'+name:name);
  assert.equal(data.length,size);
  inputs[key]=(await verified(data,digest)).toString();
}
const gains=constants(inputs.parameters,inputs.constants);
const wasmBinary=gunzipSync(fs.readFileSync(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url)));
const mj=await init({wasmBinary});
globalThis.fetch=async url=>{
  assert.equal(url.protocol,'file:');
  return new Response(fs.readFileSync(url));
};
const m=await compile(mj),configure=environment(mj,m);
const rows=prepare(mj,m,inputs.dance),reference='data/reference/dance1_subject3.txt';
const target=read(reference).toString().trim().split(/\r?\n/).map(s=>s.split(' ').map(Number));
assert.equal(target.length,rows.length);
const timing={count:0,identical:0,max:0,groups:['raw','position','velocity','torque','weight','up'].map(
  (name,i)=>({name,start:[0,36,65,94,123,124][i],end:[36,65,94,123,124,127][i],max:0,changed:0}))};
for(const g of timing.groups){
  for(let i=0;i<rows.length;i++)for(let j=g.start;j<g.end;j++){
    const d=Math.abs(rows[i][j]-target[i][j]);
    assert(d<=1e-8);
    timing.count++;
    if(d===0)timing.identical++;else g.changed++;
    g.max=Math.max(g.max,d);timing.max=Math.max(timing.max,d);
  }
}
function guardChecks(){
  const tests=[[0,0,null],[0,8,'limit'],[30,33,'limit'],[0,NaN,'invalid'],[58,0,'invalid'],
    [63,Infinity,'invalid'],[59,.51,'tilt'],[59,1.5,'fall']];
  for(const [j,x,status] of tests){
    const tracker=new Tracker(gains,new Float64Array(116));
    const obs=new Float64Array(65);obs[58]=1;obs[j]=x;
    if(j===59){obs[58]=Math.cos(x/2);obs[59]=Math.sin(x/2)}
    const it=tracker.update(obs,rows,0,()=>0);
    let value;
    do{value=it.next()}while(!value.done);
    assert.equal(value.value,status);
    assert(tracker.command.every(v=>v===0));
  }
  return tests.length;
}
const safety=guardChecks();
const trials=[],maxError=[0,0,0,0];
const pilot=process.argv.includes('--pilot');
for(const condition of conditions)for(const trial of seeds){
  if(pilot&&!(condition==='nominal'&&trial===42||condition==='random'&&trial===43||condition==='all'&&trial===45))continue;
  const spec=scenario({condition,trial});
  configure(spec);
  const e=new Episode(mj,m,rows,gains,spec);
  const stream=new Float64Array(116+rows.length*(65+116));
  stream.set(e.initial.start);
  let k=116;
  for(;;){
    const it=e.advance();
    let item;
    do{
      item=it.next();
      if(!item.done&&item.value[0]==='queue'){
        stream.set(e.measured,k);k+=65;
        stream.set(e.pending.at(-1).u,k);k+=116;
      }
    }while(!item.done);
    if(item.value)break;
  }
  assert.equal(k,stream.length);
  const r=e.report();e.close();
  assert.equal(r.result,'complete');assert.equal(r.steps,18600);assert.equal(r.updates,3721);
  const test=spawnSync(join(root,'build/compare'),[reference,files.parameters[0]],{
    cwd:root,input:new Uint8Array(stream.buffer),encoding:'utf8'
  });
  assert.equal(test.status,0,test.error?.message||test.stderr);
  const errors=test.stdout.trim().split(/\s+/).map(Number);
  assert.equal(errors.length,4);
  assert(errors.every(v=>v<=1e-6),'Unexpected command differences '+errors);
  errors.forEach((v,j)=>maxError[j]=Math.max(v,maxError[j]));
  trials.push({...r,errors});
  console.log(condition,trial,r.joint_error_deg.toFixed(6),r.max_tilt_deg.toFixed(6),errors.map(x=>x.toExponential(3)).join(' '));
}
m.delete();
const commands=rows.length*trials.length;
const summary={runtime:process.version,safety,reference:timing,commands,scalars:commands*116,maxError};
console.log(JSON.stringify(summary));
fs.writeFileSync(join(root,pilot?'pilot.json':'paired.json'),JSON.stringify({...summary,trials},null,2)+'\n');
