// Sensor-only comparison. Integrate the same forced native commands in the
// two WASM builds. Require exactly equal bodies, contacts and draw calls.
// Only the rounded draw primitives and sensor checksums leave this process.
import {readFile,open} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const [src]=process.argv.slice(2);
if(!src)throw Error('raster.mjs reference-directory');
const {starts}=JSON.parse(await readFile(join(src,'anchors.json')));
const sha=v=>createHash('sha256').update(v).digest('hex');
const die=()=>{throw Error('Unexpected Chipmunk I/O')};
async function build(dir){
  const raw=await readFile(new URL('../../docs/lab/'+dir+'/world.wasm',import.meta.url));
  const {instance}=await WebAssembly.instantiate(raw,{wasi_snapshot_preview1:{
    fd_write:die,fd_seek:die,fd_close:die,poll_oneoff:die}});
  const w=instance.exports;w._initialize();
  const state=()=>new Float64Array(w.memory.buffer,w.measure(),11);
  return {
    sha:sha(raw),state,reset:w.reset_world,
    step(x,y){
      w.begin_action();
      for(let i=0;i<10;i++){
        const [a,b,c,d]=state();
        w.update_velocity(100*(x-a)-20*c,100*(y-b)-20*d);
        w.advance_world();
      }
    },
    frame(){
      const image=new Uint8Array(w.memory.buffer,w.sensor(),27648);
      const mask=new Uint8Array(9216);
      for(let i=0,j=0;i<9216;i++,j+=3)
        mask[i]=Math.max(image[j],image[j+1],image[j+2])<185?1:0;
      return [sha(image),sha(mask)];
    },
    geometry(){
      const xs=new Int32Array(w.memory.buffer,w.commands(),577);
      return Array.from({length:xs[0]},(_,i)=>{
        const j=1+i*9;
        return Array.from(xs.subarray(j,j+[0,9,9,3,5,5][xs[j]]));
      });
    }
  };
}
const before=await build('pixel'),after=await build('push-golf');
const fp=await open(join(src,'shapes.gz'),'w');
try{
  await fp.write(gzipSync(JSON.stringify([before.sha,after.sha])+'\n'));
  let total=0;
  for(const group of ['360-300000','360-100000']){
    const stream=createInterface({input:createReadStream(join(src,group+'.jsonl'),'utf8'),crlfDelay:Infinity});
    for await(const line of stream){
      const {seed,actions}=JSON.parse(line);
      for(const b of [before,after])b.reset(...starts[seed]);
      const rows=[];
      for(let i=0;i<=actions.length;i++){
        if(i)for(const b of [before,after])b.step(...actions[i-1]);
        const ops=after.geometry();
        assert.deepEqual(before.state(),after.state());
        assert.deepEqual(before.geometry(),ops);
        rows.push([seed,i,ops,before.frame(),after.frame()]);
        total++;
      }
      await fp.write(gzipSync(rows.map(r=>JSON.stringify(r)).join('\n')+'\n',{level:1}));
    }
  }
  console.log('Equal physics and draw primitives on',total,'frames');
}finally{await fp.close()}
