// Compare both Wasm builds with the original firmware's host logs. The browser
// receives only the sensor data and the binaries. Match the logs outside it.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {strict as assert} from 'node:assert';
import {browserRun} from './serve.mjs';
const folder=resolve(import.meta.dirname,'../../docs/lab/bottle-line-counter');
if(!process.argv[2])throw Error('Pass the build proof directory');
const proof=resolve(process.argv[2]);
const hash=x=>createHash('sha256').update(x).digest('hex');
const bare=readFileSync(resolve(proof,'bare.wasm'));
const observed=readFileSync(resolve(folder,'observed.wasm'));
const source=JSON.parse(readFileSync(resolve(folder,'source.json')));
const original=readFileSync(resolve(proof,'frames.bin'));
assert.equal(hash(original),'313b1bad7b1d8254fbd19329f74b148ecb35dec8934b3490833fe3e4f16d6657');
const rgb=hash(original.subarray(16));
const results={commit:'4781743f2be7cd49b927f7ad9b965cf567054e7e',
    sha256:{bare:hash(bare),observed:hash(observed),rgb,core:hash(source['core.c']),rules:hash(source['rules.h'])},
    browser:null,conditions:[]};
await browserRun(async (page,_,version)=>{
  results.browser=version;
  const data=await page.evaluate(async bytes=>{
    const base='/lab/bottle-line-counter/';
    const {conditions,decodePart,eventLog,counter,frames}=await import(base+'counter.js');
    const seen=await WebAssembly.compile(await(await fetch(base+'observed.wasm')).arrayBuffer());
    const plain=await WebAssembly.compile(new Uint8Array(bytes));
    const metadata=await(await fetch(base+'frames.json')).json();
    const inputs=[];
    for(const piece of metadata){
      if(inputs.length!==piece.start)throw Error('Frame gap');
      const values=await(await fetch(base+piece.name)).arrayBuffer();
      inputs.push(...await decodePart(piece,values));
    }
    if(inputs.length!==frames)throw Error('Frame count');
    const rgb=await crypto.subtle.digest('SHA-256',await(new Blob(inputs)).arrayBuffer());
    const files=await(await fetch(base+'source.json')).json();
    const rules=Array.from(files['rules.h'].split('={').pop().matchAll(/-?\d+/g),m=>Number(m[0]));
    if(rules.length!==48)throw Error('Rule count');
    const trials=[];
    for(const mode of conditions){
      const a=counter(plain),b=counter(seen);
      if(a.rules.some((v,i)=>v!==rules[i])||b.rules.some((v,i)=>v!==rules[i]))throw Error('Rule mismatch');
      const log=[],events=[];
      let total=0,boxes=0,steps=0;
      for(let frame=0;frame<inputs.length;frame++){
        const r=b.run(inputs[frame],mode),raw=a.run(inputs[frame],mode);
        if(raw.hits.length||raw.total!==r.total||JSON.stringify(raw.boxes)!==JSON.stringify(r.boxes))
          throw Error('Instrumentation changed results at '+mode+' / '+frame);
        const trace=eventLog(r,x=>x);
        const op=trace.ops.at(-1),n=r.boxes.length;
        if(op.total!==r.total||op.found!==n||op.assigned!==n||trace.red.length!==300||trace.necks.length!==97)
          throw Error('Trace did not commit at '+mode+' / '+frame);
        if(trace.ops.slice(0,5).map(x=>x.sourceLine).join(',')!=='12,27,12,17,12')
          throw Error('Scan order');
        let last=total;
        for(const call of trace.ops){
          if(call.sourceLine===113){
            const box=r.boxes[call.hit.a];
            if(box.id!==call.hit.b||!box.done||box.ms!==call.hit.c||box.cy!==call.hit.d)
              throw Error('Crossing values');
            last++;
          }
          if(call.total!==last)throw Error('Crossing count');
        }
        const id=frame*5;
        log.push(['FRAME',id,n,...r.boxes.map(o=>[o.x,o.y,o.w,o.h,o.q].join(','))].join(' '));
        log.push(['TRACK',id,n,...r.boxes.map(o=>[o.id,o.done].join(','))].join(' '));
        for(const box of r.boxes)if(box.ms){
          events.push({id:box.id,at_ms:box.ms,confirmed_ms:frame*200,y:box.cy});
          log.push('CROSS id='+box.id+' frame='+id+' at_ms='+box.ms+
                  ' confirm_ms='+(frame*200)+' y_px='+box.cy+' count='+(++total));
        }
        if(total!==r.total||total!==last)throw Error('Missing crossing');
        boxes+=n;
        steps+=trace.ops.length;
      }
      trials.push({mode,frames,boxes,steps,total,events,log});
    }
    return {rgb:Array.from(new Uint8Array(rgb),x=>x.toString(16).padStart(2,'0')).join(''),trials};
  },Array.from(bare));
  assert.equal(data.rgb,rgb);
  assert.deepEqual(data.trials.map(x=>x.total),[4,4,0,0,4,0,4]);
  for(const {mode,log,...stats} of data.trials){
    const expected=readFileSync(resolve(proof,mode+'.txt'),'utf8').split(/\r?\n/).filter(r=>/^(FRAME|TRACK|CROSS) /.test(r)).map(r=>r.trim());
    assert.equal(log.length,expected.length,mode);
    log.forEach((line,i)=>assert.equal(line,expected[i],mode+' output '+i));
    const sha256=hash(log.join('\n')+'\n');
    results.conditions.push({mode,...stats,matches:log.length,sha256});
    console.log([mode,stats.frames,stats.boxes,stats.steps,stats.total,sha256].join(' '));
  }
});
writeFileSync(resolve(import.meta.dirname,'verification.json'),JSON.stringify(results,null,2)+'\n');
