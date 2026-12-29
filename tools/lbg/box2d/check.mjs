// Compare every observation, action, reward and stop with the pinned Python runs.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tickBox} from '../../../docs/lab/classic/box/policy.js';
import {trials} from '../../../docs/lab/classic/box/parameters.js';
import {loadBox,simulateBox} from '../../../docs/lab/classic/box/physics.js';
const [folder,...args]=process.argv.slice(2);
const site=new URL('../../../docs/lab/classic/box/',import.meta.url);
const e=await loadBox(readFileSync(new URL('world.wasm',site)));
const seeds=JSON.parse(readFileSync(new URL('seeds.json',site)));
const episodes={},hashes={},stats=[],orders=[];
const walkingIds=['gait1','gait2','improved','initial','tuned'];
const seq=args.includes('--sequential');
const orderFile=new URL('order.bin',site);
const allSlots=seq?null:new Uint16Array(readFileSync(orderFile).buffer);

let bad=0;
for(const name of readdirSync(folder).filter(f=>f.endsWith('.json')).sort()){
  const {scene,id,initial,checks,config,line,exact}=JSON.parse(readFileSync(join(folder,name)));
  e.dispose();
  const label=scene+'-'+id;
  if(process.env.ONLY&&!label.includes(process.env.ONLY))continue;
  assert.deepEqual({line,config},trials[scene][id]);
  const buf=readFileSync(join(folder,label+'.bin'));
  hashes[label]=createHash('sha256').update(buf).digest('hex');
  const trace=new Float64Array(buf.buffer,buf.byteOffset,buf.byteLength/8);
  const inputs=scene==='walker'?4:1,width=initial[0].length,record=width+inputs+1;
  let offset=0,passed=0,frames=0,delta=0,shown=0;
  assert.equal(exact,50);
  episodes[label]=checks.map(([k,total,n,score])=>{assert.equal(k,n);assert.equal(total,score);return [k,total]});
  for(const [i,[length,total]] of checks.entries()){
    let slots;
    if(scene==='walker'&&i){
      if(seq){
        e.recycle();
        orders.push(...new Uint16Array(e.memory.buffer,e.slotsPtr(),407));
        slots='sequential';
      }else{
        const at=(walkingIds.indexOf(id)*49+i-1)*407;
        slots=allSlots.slice(at,at+407);
      }
    }
    const env=simulateBox(e,scene,seeds[i],slots);
    const error=(k,field,got,want)=>{
      if(!shown++)console.error(label,i+1000,k,field,'got',got,'expected',want,'launch',env.launch);
      throw Error('mismatch');
    };
    const check=(k,field,x,y)=>{for(let j=0;j<x.length;j++)if(x[j]!==y[j])error(k,field+'['+j+']',x[j],y[j])};
    try{
      check(0,'reset',env.state,initial[i]);
      for(let k=0;k<length;++k){
        const p=offset+k*record,b=p+inputs;
        for(const op of tickBox(env,id)){}
        check(k+1,'action',inputs===1?[env.action]:env.action,trace.subarray(p,b));
        check(k+1,'state',env.state,trace.subarray(b,b+width));
        const expected=trace[b+width];
        delta=Math.max(delta,Math.abs(env.reward-expected));
        if(env.reward!==expected)error(k+1,'reward',env.reward,expected);
        if(env.done!==(k+1===length))error(k+1,'stop',env.outcome,length);
      }
      if(env.score!==total)error(length,'total',env.score,total);
      passed++;
    }catch(err){if(err.message!=='mismatch')throw err}
    offset+=length*record;
    frames+=length;
  }
  assert.equal(offset,trace.length);
  bad+=checks.length-passed;
  console.log(label,'trial',line,'exact',passed+'/'+checks.length,'steps',frames,'max reward delta',delta);
  stats.push([label,frames]);
}
if(bad)process.exit(1);
if(args.includes('--write')){
  assert.equal(stats.length,8);
  if(seq){
    assert.equal(orders.length,5*49*407);
    writeFileSync(orderFile,new Uint16Array(orders));
  }
  writeFileSync(new URL('hashes.json',import.meta.url),JSON.stringify(hashes,null,2)+'\n');
  writeFileSync(new URL('episodes.json',import.meta.url),JSON.stringify(episodes,null,0)+'\n');
}
