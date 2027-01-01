// Match the development starts and interventions in upstream test_negative_controls.
import assert from 'node:assert/strict';
import {launch,worker} from './browser.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {slot} from '../../docs/lab/pochen-jepa/trials.js';
const [root,reference,out]=process.argv.slice(2);
const expectations=JSON.parse(readFileSync(reference));
async function run({base,keys}){
  const [{bench,program},{trial},{default:init},r]=await Promise.all([
    import(base+'pochen-jepa/environment.js'),import(base+'pochen-jepa/loop.js'),
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),code=await program();
  for(const {key,task} of keys){
    const work=await bench(mj,task,code);
    try{
      const result={task,still:work.setup(key).scene.finish()};
      for(const sight of task==='jepa_perturbation'?['live','gray','stale']:['live','gray']){
        const run=trial(work,key,{sight}),s=run.scene;
        let head;
        for(;!s.verdict;){
          for(const op of run.tick()){
            if(op!=='see')continue;
            const x=run.look;
            if(sight==='gray'&&x.frame.some(v=>v!==128))throw Error('Gray input drift');
            if(sight==='stale'&&x.camera===0){
              if(head&&head!==x.frame)throw Error('Head frame changed');
              head=x.frame;
            }
          }
        }
        result[sight]={...s.verdict,requests:s.samples.length};
      }
      postMessage({key,result});
    }finally{work.dispose()}
  }
}

const rows={},base=new URL('lab/',root).href,{page,browser}=await launch(root);
try{
  await page.goto(base+'pochen-jepa/files.json');
  await page.exposeFunction('reportRow',({key,result})=>{rows[key]=result});
  await worker(page,run,{base,keys:Object.keys(expectations).map(key=>({key,task:slot(key).task}))});
  const data=[];
  for(const [key,native] of Object.entries(expectations)){
    const chrome=rows[key];
    assert.equal(chrome.task,native.task);
    assert(chrome.live.success);
    for(const [condition,v] of Object.entries(native)){
      if(condition==='task')continue;
      const a=chrome[condition];
      assert.equal(a.success,v.success);
      if(condition==='gray'){
        assert.equal(a.requests,v.requests);assert.equal(a.steps,v.steps);
        assert.deepEqual(a.frames,[0,0,0]);
      }
      if(condition==='stale')assert.equal(a.frames[0],1);
    }
    data.push({case:key,native,chrome});
  }
  console.log('Verified',data.length,'starts with all 11 negative controls');
  writeFileSync(out,JSON.stringify(data,null,2)+'\n');
}finally{await browser.close()}
