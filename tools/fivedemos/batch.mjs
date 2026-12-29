// Supply the author's release tree and a local or public viewer URL.
// The browser receives scene keys, never the published scores or trajectories.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {appendFileSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {layouts} from '../../docs/lab/fivedemos/layouts.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const [tree,output,base='http://127.0.0.1:4198/']=process.argv.slice(2);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(name,digest)=>{
  const bytes=readFileSync(join(tree,'results',name+'.json'));
  assert.equal(sha(bytes),digest);
  return JSON.parse(bytes).episodes;
};
const refs={
 test:read('pose_test','c618b916bb531b37d514fa9b11e58faa7f479b1a3256abf210bc3c70a2b458f0'),
 stress:read('stress','040e8b7a1fffb3025047b5a4b1fc12a5f938fd191094a5f5c51e1d9eee3503c1'),
 pair:read('ablation','aca2db417577baf7a54036e6a3d364b204cf3bf56fbf37a292d7aa8ce0b349bd')
};
const keys=Object.keys(layouts.hash).sort((a,b)=>{
 const rank=k=>k.includes('-pair-')?0:k.includes('-stress-')?1:2;
 return rank(a)-rank(b);
});
const here=new URL('../../docs/lab/fivedemos/',import.meta.url);
const modules=['pair.js','world.js','policy.js','layout.js','layouts.js'];
const digests=Object.fromEntries(modules.map(n=>[n,sha(readFileSync(new URL(n,here)))]));
const runKey=sha(JSON.stringify({base,digests}));
const data=new Map();
if(existsSync(output)){
  for(const row of readFileSync(output,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)){
    assert.equal(row.runKey,runKey,'Use a fresh results path when changing the code or URL');
    assert(!data.has(row.key));data.set(row.key,row);
  }
}
const remaining=keys.filter(k=>!data.has(k));
if(remaining.length){
  const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
  try{
    const page=await browser.newPage();
    const url=new URL('lab/fivedemos/LICENSE.txt',base);
    await page.goto(url.href);
    const actual=await page.evaluate(async names=>{
      const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
      const dir=new URL('./',location.href);
      const get=name=>new URL(name,dir).href;
      const {default:init}=await import(get('../vendor/mj42/init.js'));
      const file=await fetch(get('../vendor/mj42/mujoco.bin'));
      const wasmBinary=await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if(await sha(wasmBinary)!=='669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a')
        throw Error('MuJoCo binary changed');
      const mj=await init({wasmBinary});
      if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo version');
      const {Table}=await import(get('world.js?v=layouts'));
      const {episode}=await import(get('policy.js?v=layouts'));
      const {finish,paired}=await import(get('pair.js?v=layouts'));
      const {batch}=await import(get('layout.js?v=layouts'));
      window.runBatch=async key=>{
        const scenes=await batch(key);
        return scenes.map(spec=>{
          if(key.includes('-pair-'))return paired(mj,spec);
          const table=new Table(mj,spec,'revised');
          return finish(table,episode(table,10));
        });
      };
      return Object.fromEntries(await Promise.all(names.map(async n=>[n,await sha(await (await fetch(get(n))).arrayBuffer())])));
    },modules);
    assert.deepEqual(actual,digests);
    for(const key of remaining){
      const values=await page.evaluate(key=>window.runBatch(key),key);
      const row={key,runKey,browser:browser.version(),values};
      appendFileSync(output,JSON.stringify(row)+'\n');
      data.set(key,row);
      if(data.size%5===0||data.size<=2||data.size===keys.length)console.log(data.size,'/',keys.length,key,new Date().toISOString());
    }
  }finally{await browser.close()}
}
assert.equal(data.size,keys.length);
const group={},rows=[],seen=new Set(),mismatches=[];
for(const key of keys){
  const [task,set]=key.split('-');
  for(const item of data.get(key).values){
    const seed=set==='pair'?item.feedback.seed:item.seed;
    const record=refs[set].find(row=>row.seed===seed&&(set==='pair'||row.task===task));
    assert(record,'Unknown scene');
    for(const kind of set==='pair'?['feedback','clean','replay']:[set]){
      const id=kind+'-'+task+'-'+seed;
      assert(!seen.has(id));seen.add(id);
      const r=set==='pair'?record[kind]:record;
      const x=set==='pair'?item[kind]:item;
      const matches=['task','seed','ok','fail','moves','sim_s'].every(k=>JSON.stringify(r[k])===JSON.stringify(x[k]));
      assert.deepEqual(Object.keys(x.metrics).sort(),Object.keys(r.metrics).sort());
      const delta=Math.max(...Object.keys(r.metrics).flatMap(k=>{
        const a=[r.metrics[k]].flat(),b=[x.metrics[k]].flat();
        assert.equal(a.length,b.length);
        return a.map((v,i)=>Math.abs(v-b[i]));
      }));
      if(set==='pair'&&kind!=='clean')assert.deepEqual(x.events,record.pushes);
      if(kind==='replay')assert.equal(x.draws,0);
      if(!matches)mismatches.push({id,r,x});
      const g=group[kind]??={runs:0,passes:0,matches:0,maxError:0,exact:0,maxDraws:0};
      g.runs++;g.matches+=+matches;g.passes+=+x.ok;
      g.maxDraws=Math.max(g.maxDraws,x.draws);
      g.maxError=Math.max(g.maxError,delta);g.exact+=+(delta===0);
      rows.push([kind,task,seed,+r.ok,+x.ok,r.moves,x.moves,r.sim_s,x.sim_s,r.fail.join('|'),x.fail.join('|'),+matches,delta.toFixed(5)].join(','));
    }
  }
}
assert.equal(rows.length,3072);
const report=['split,scene,seed,published_pass,browser_pass,published_moves,browser_moves,published_seconds,browser_seconds,published_fail,browser_fail,matched,max_abs_metric_delta',...rows].join('\n')+'\n';
console.log(JSON.stringify({browser:[...new Set([...data.values()].map(r=>r.browser))],group},null,2));
if(mismatches.length)console.log(mismatches.slice(0,6));
const path=new URL('./episodes.csv',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(path,report);
else assert.equal(sha(report),sha(readFileSync(path)));
assert.equal(mismatches.length,0);
