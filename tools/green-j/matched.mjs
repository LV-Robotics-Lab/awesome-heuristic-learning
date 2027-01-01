/** Same-input controller-only comparison. No physics command enters the page. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {launch} from './serve.mjs';

const pair=process.env.GJ_PAIR;
if(!pair)throw Error('Set GJ_PAIR to the temporary folder created with matched.py');
const trials=JSON.parse(readFileSync(resolve(pair,'manifest.json')));
const starts=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../docs/lab/green-j/files.json')));
const digest=b=>createHash('sha256').update(b).digest('hex');
const results=[];

async function sameInput({name,seed,revision,clean}){
  const {controller}=await import('/lab/green-j/controller.js');
  const signal=new AbortController().signal;
  const code=await controller({revision},signal,globalThis.interpreter);
  const frames=new Uint8Array(await (await fetch('/pair/'+name+'.rgb')).arrayBuffer());
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
    x=>x.toString(16).padStart(2,'0')).join('');
  try{
    if(await digest(frames)!==clean)throw Error('Images changed');
    const rgb=new Uint8Array(frames.length+frames.length/230400);
    const ctrl=new Float64Array(30000*14),calls=[];
    let frame=0,steps=0;
    code.reset({seed});
    while(true){
      const [kind,value]=code.resume();
      if(kind==='stop')break;
      if(kind==='action'){
        if(steps>=30000)throw Error('Extra command');
        ctrl.set(value,14*steps++);
      }else if(kind==='request'){
        const at=frame*230400;
        calls.push([steps,value]);
        if(at>=frames.length)throw Error('Extra frame');
        code.lighting();
        const noisy=code.expose(frames.subarray(at,at+230400));
        rgb[frame*230401]=value;
        rgb.set(noisy,frame*230401+1);
        frame++;
      }else throw Error(kind);
    }
    const bytes=new Uint8Array(ctrl.buffer,0,14*steps*8);
    return {steps,calls,rgb:await digest(rgb),ctrl:bytes.toBase64()};
  }finally{code.dispose()}
}

await launch(async(page,origin,chrome)=>{
  await page.goto(origin+'/empty');
  await page.evaluate(async()=>{
    const {runtime}=await import('/lab/jepa2265/source.js');
    globalThis.interpreter=await runtime();
  });
  for(const t of trials){
    const name=t.layout+'-'+t.edit;
    const r=await page.evaluate(sameInput,{name,seed:starts[t.layout].seed,revision:t.edit,clean:t.clean});
    assert.equal(r.steps,t.steps,name);
    assert.deepEqual(r.calls,t.calls,name);
    assert.equal(r.rgb,t.rgb,name);
    const a=readFileSync(resolve(pair,name+'.f64')),b=Buffer.from(r.ctrl,'base64');
    assert.equal(digest(a),t.actions);assert.equal(a.length,b.length);
    let maximum=0,index=null,unequal=0;
    for(let i=0;i<a.length;i+=8){
      const error=Math.abs(a.readDoubleLE(i)-b.readDoubleLE(i));
      assert(Number.isFinite(error));
      if(error>maximum){maximum=error;index=i/8}
      if(error!==0)unequal++;
    }
    const browser=digest(b);
    results.push({layout:t.layout,edit:t.edit,commands:t.steps,frames:t.calls.length,
      equalCalls:true,equalRGB:true,rgb:t.rgb,native:t.actions,browser,unequal,
      maxAbsolute:maximum,at:index===null?null:[Math.floor(index/14),index%14]});
    console.error(name,maximum,unequal);
  }
  console.log(JSON.stringify({
    chrome,paint:'EPJA',cases:results.length,
    commands:results.reduce((s,r)=>s+r.commands,0),frames:results.reduce((s,r)=>s+r.frames,0),
    exact:results.filter(r=>r.native===r.browser).length,
    maxAbsolute:Math.max(...results.map(r=>r.maxAbsolute)),results},null,2));
});
