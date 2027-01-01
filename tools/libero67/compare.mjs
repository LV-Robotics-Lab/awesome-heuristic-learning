import {launch} from './serve.mjs';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';

const file=name=>resolve(import.meta.dirname,name);
const rows=name=>readFileSync(file(name),'utf8').trim().split('\n').map(x=>JSON.parse(x));
const compare=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const modes=['both','both-frozen','basket','basket-frozen','item','item-frozen','none','none-frozen'];
const output=process.env.L67_OUTPUT||import.meta.dirname;
const write=(name,item)=>writeFileSync(resolve(output,name),JSON.stringify(item,null,2)+'\n');
const [policy,libero]=process.argv.slice(2);
assert.ok(policy&&libero,'Pass the controller and original LIBERO directories');
const native=rows('native.jsonl');
const key=row=>row.j+'-'+row.mode;
const map=new Map(native.map(row=>[key(row),row]));
assert.equal(map.size,160);
const digest={};
const start=Date.now();
const out=resolve(output,'chrome.jsonl');
const list=process.env.L67_SHORT?[48]:[48,...Array.from({length:20},(_,i)=>i+30).filter(i=>i!==48)];
const done=process.env.L67_RESUME?new Map(rows(out).map(x=>[key(x),x])):new Map();
if(!done.size)writeFileSync(out,'');
await launch(policy,libero,async(page,origin,version)=>{
  digest.chrome=version;
  async function open(demo){
    await page.goto(origin+'/empty');
    return page.evaluate(async demo=>{
      const {receive}=await import('./lab/libero67/assets.js');
      const pick=await receive(demo,new AbortController().signal);
      if(pick.need().length)throw Error('Missing '+pick.need().map(([key])=>key).join(' '));
      const worker=new Worker('/tools67/worker.mjs',{type:'module'});
      globalThis.task=data=>new Promise((resolve,reject)=>{
        worker.onerror=ev=>reject(Error(ev.message));
        worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        worker.postMessage(data);
      });
      return (await task({boot:{demo,data:pick.data}})).info;
    },demo);
  }
  digest.recording=await open(true);
  const demo=await page.evaluate(()=>task({config:{j:48,mode:'both'},demo:true,trace:true}));
  assert.equal(demo.result.steps,217);
  assert.ok(demo.result.exact||demo.result.rounded==='e8a4ac0098d2c5df92908c68e46672fbd993826de4086bf27dbb78df29ddca4c');
  digest.demo=demo;
  console.log('217 actions checked',demo.result.rounded);
  digest.live=await open(false);
  console.log(digest.live);
  const check=async(j,mode,trace)=>page.evaluate(async ({j,mode,trace})=>{
    const data=await task({config:{j,mode},trace});
    if(data.first){
      for(const k of ['front','wrist']){
        const arr=data.first[k];
        const sha=await crypto.subtle.digest('SHA-256',arr);
        data.first[k]=[...new Uint8Array(sha)].map(i=>i.toString(16).padStart(2,'0')).join('');
      }
    }
    return data;
  },{j,mode,trace});
  for(const j of list)for(const mode of modes){
    const k=key({j,mode}),a=map.get(k);
    if(done.has(k))continue;
    const {result}=await check(j,mode,false);
    const b={...result,mode};
    appendFileSync(out,JSON.stringify(b)+'\n');
    done.set(k,b);
    console.log(done.size,k,b.steps,b.success,compare(a.phases,b.phases)?'phases':'changed',Math.round((Date.now()-start)/1000));
    if(j===48&&['both','basket','basket-frozen'].includes(mode)){
      const {result,first,evidence}=await check(j,mode,true);
      digest.traced??={};
      digest.traced[mode]={first,evidence,same:compare(result,Object.fromEntries(Object.entries(b).filter(([name])=>name!=='mode')))};
      assert.ok(digest.traced[mode].same,'Observer changed the numerical result');
    }
    // Only the per-case log is persisted until all comparisons finish.
  }
});
if(done.size===160){
  const fields=['success','hit','kept','valid_push','released','withdrew','lifted','steps','phases','requests','events',
                'actions_sha256','item_cm','basket_cm'];
  const byMode={};
  for(const mode of [...modes,'all']){
    const group=native.filter(x=>mode==='all'||x.mode===mode);
    const equal=k=>group.filter(x=>k in x&&compare(x[k],done.get(key(x))[k])).length;
    const valid=k=>group.filter(x=>k in x).length;
    byMode[mode]={count:group.length,native:group.filter(x=>x.success).length,chrome:group.filter(x=>done.get(key(x)).success).length,
      equal:Object.fromEntries(fields.filter(valid).map(k=>[k,[equal(k),valid(k)]])),
      changed:group.filter(x=>x.success!==done.get(key(x)).success).map(x=>key(x))};
  }
  console.log(byMode.all);
  digest.pairs=byMode;
}
write('checks.json',digest);
