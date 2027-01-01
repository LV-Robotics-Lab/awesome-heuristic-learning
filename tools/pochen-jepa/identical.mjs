// Diagnostic only. Input contains native sensor bytes plus controller requests.
// This script is outside the player and never loaded by the browser demo.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {controller} from '../../docs/lab/pochen-jepa/transport.js';
import {sums} from '../../docs/lab/pochen-jepa/probes.js';
import {createHash} from 'node:crypto';

const root=fileURLToPath(new URL('../../docs/lab/pochen-jepa/',import.meta.url));
const read=name=>fs.readFileSync(path.join(root,name));
const bin=read('controller.wasm');
assert.equal(createHash('sha256').update(bin).digest('hex'),sums['controller.wasm']);
const mod=await WebAssembly.compile(bin);
assert.deepEqual(WebAssembly.Module.imports(mod).map(i=>i.module+'.'+i.name).sort(),
  ['env.enter','env.leave','env.pause','env.rgb','env.scanned']);
assert(!WebAssembly.Module.imports(mod).some(i=>i.kind!=='function'));
function evaluate(key,rgb,controls,cameras){
  const expected=new Float64Array(controls.buffer,controls.byteOffset,controls.length/8);
  assert.equal(cameras.length*230400,rgb.length);
  const repeat=Array.from({length:2},(_,i)=>{
    const machine=controller(mod,{probes:i===0});
    let reply,frame=0,step=0,error=0,mae=0,same=0,events=0,maxDepth=0;
    const lines=new Set(),digest=createHash('sha256');
    for(;;){
      const {line,code,values,stack}=machine.resume(reply);
      reply=null;
      maxDepth=Math.max(maxDepth,stack.length);
      lines.add(line);
      if(++events>600000)throw Error('Bound exceeded');
      if(code<0)continue;
      if(code===4)break;
      if(code<3){
        if(step!==cameras[frame]?.[0]||code!==cameras[frame]?.[1]){
          return {case:key,divergence:'request',frame,step,expected:cameras[frame]||null,actual:[step,code]};
        }

        reply=rgb.subarray(frame*230400,(frame+1)*230400);
        frame++;
      }else{
        assert.equal(values.length,14);
        if(step*14>=expected.length)return {case:key,divergence:'unexpected-command',step,frame};
        digest.update(values);
        for(let j=0;j<14;j++){
          const diff=Math.abs(values[j]-expected[step*14+j]);
          assert(Number.isFinite(diff));
          same+=Number(diff===0);
          error=Math.max(error,diff);
          mae+=diff;
        }
        step++;
      }
    }
    if(step*14!==expected.length||frame!==cameras.length){
      return {case:key,divergence:'stop',frame,step,expected:[expected.length/14,cameras.length]};
    }
    return {case:key,step,frame,values:expected.length,same,error,mae:mae/expected.length,
      maxDepth,lines:lines.size,events,digest:digest.digest('hex')};
  });
  if(repeat[0].divergence||repeat[1].divergence){
    assert.deepEqual(repeat[0],repeat[1],'Changing probe mode altered the first disagreement');
    return repeat[0];
  }
  assert.equal(repeat[0].digest,repeat[1].digest);
  return repeat[0];
}

const folder=process.argv[2];
if(folder==='--pipe'){
  // Synchronous hand-off from align.py. The producer waits for this one
  // result before starting another simulation. No sensor data is persisted.
  let chunks=[],bytes=0,length=0;
  process.stdout.write('ready\n');
  for await(const chunk of process.stdin){
    if(!length&&!bytes&&chunk.length>=4)length=chunk.readUInt32LE(0);
    chunks.push(chunk);bytes+=chunk.length;
    if(!length&&bytes>=4)length=Buffer.concat(chunks,bytes).readUInt32LE(0);
    if(length>32000000)throw Error('Unexpected packet size');
    if(!length||bytes<length)continue;
    assert.equal(bytes,length);
    const buffer=Buffer.concat(chunks,bytes);
    const end=buffer.readUInt32LE(4)+8;
    const [key,cameras,count]=JSON.parse(buffer.subarray(8,end).toString('utf8'));
    const start=(end+7)&~7, offset=start+count*14*8;
    const result=evaluate(key,buffer.subarray(offset),buffer.subarray(start,offset),cameras);
    chunks=[];bytes=length=0;
    process.stdout.write(JSON.stringify(result)+'\n');
  }
  assert.equal(bytes,0);
}else{
  const stats=[];
  for(const key of fs.readdirSync(folder).sort()){
    const get=name=>fs.readFileSync(path.join(folder,key,name));
    const row=evaluate(key,get('rgb.bin'),get('targets.bin'),JSON.parse(get('cameras.json')));
    assert(!row.divergence,JSON.stringify(row));
    assert(row.error<=1e-11, key+' target disagreement '+row.error);
    stats.push(row);
  }
  console.log(JSON.stringify(stats,null,2));
}
