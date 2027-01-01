// Keep one C++ object file and vary only the linked float math functions.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

export function testMath(cases,build,dest){
  const runs=cases.map(({trial,input})=>{
    const row=input.subarray(0,input.indexOf(10)+1);
    const n=input.readFloatLE(row.length+4*4);
    const stride=65*4,width=30*4;
    const start=row.length+stride+n*16;
    const bytes=Buffer.alloc(Number(trial[7])*width);
    assert.equal(start+Number(trial[7])*stride,input.length);
    for(let i=0;i<Number(trial[7]);++i)
      input.copy(bytes,i*width,start+stride*i,start+stride*i+width);
    return {label:trial.slice(0,3),row,bytes};
  });
  const input=Buffer.concat(runs.map(x=>x.row));
  function run(name){
    const cmd=spawnSync(resolve(build,name),['frames'],{input,maxBuffer:180*1024*1024});
    if(cmd.status!==0)throw cmd.error||Error(cmd.stderr.toString());
    return cmd.stdout;
  }
  const data=['lib,suite,seed,policy,first_difference,native_ticks,chrome_ticks,native_outcome,chrome_outcome'];
  const baseline=run('plain');
  for(const name of ['system','atan','asin','arc','rotation','all']){
    const track=run('math/'+name);
    if(name==='system')assert(track.equals(baseline),'compiler control differs from plain native build');
    let next=0,identical=0,verdicts=0,durations=0,changed=0;
    for(const {label,bytes} of runs){
      const start=next;
      do {next+=120;}while(!track.readFloatLE(next-112));
      const native=track.subarray(start,next);
      const verdict=native.readFloatLE(native.length-112);
      const web=bytes.readFloatLE(bytes.length-112);
      assert.equal(native.readFloatLE(native.length-120),native.length/120);
      if(web!==verdict)verdicts++;
      if(native.length!==bytes.length)durations++;
      let first=0;
      if(native.equals(bytes))identical++;
      else{
        for(let i=0;i<Math.min(native.length,bytes.length);i+=120){
          if(!native.subarray(i,i+120).equals(bytes.subarray(i,i+120))){
            ++changed;if(!first)first=i/120+1;
          }
        }
        if(!first)first=Math.min(bytes.length,native.length)/120+1;
      }
      data.push([name,...label,first,native.length/120,bytes.length/120,verdict,web].join(','));
    }
    assert.equal(next,track.length);
    console.log(name,{identical,changed,durations,verdicts});
  }
  writeFileSync(dest,data.join('\n')+'\n');
}
