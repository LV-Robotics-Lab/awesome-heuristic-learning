// Recompute every action and score. With a trace directory, compare every post-step state too.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {simulate} from '../../docs/lab/classic/dynamics.js';
import {tick} from '../../docs/lab/classic/policy.js';
import {planner} from '../../docs/lab/classic/planner.js';
const root=fileURLToPath(new URL('../../docs/lab/classic/',import.meta.url));
const dir=process.argv.slice(2).find(s=>!s.startsWith('-'));
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const table=planner();
assert.equal(hash(table),'4e42c75cc884da82220066c17d0224500d6f00842d8192869433678c349f94d2');
const published=read(new URL('./classic-returns.json',import.meta.url));
const suite={cart:['initial','improved'],mountain:['initial','improved'],acro:['initial','improved','tree']};
const treePath='heuristic_learning/results/acrobot_tree_policy.json';
const local=process.env.LBG_ROOT?path.resolve(process.env.LBG_ROOT,treePath):path.resolve(root,'../../media/sources/hl-acrobot_tree_policy.json.txt');
const bytes=fs.existsSync(local)?fs.readFileSync(local):Buffer.from(await (await fetch(
  'https://raw.githubusercontent.com/Trinkle23897/learning-beyond-gradients/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/'+treePath)).arrayBuffer());
assert.equal(hash(bytes),'cd1531533b1ab8ed0630e23f41e17caac74e28c25158fc90569d291ac9e713ac');
const tree=JSON.parse(bytes);
const results={};
for(const [key,versions] of Object.entries(suite)){
  const starts=read(path.join(root,key+'-resets.json'));
  assert.equal(starts.length,50);
  for(const version of versions){
    const id=key+'-'+version;
    const expected=dir?read(path.join(dir,id+'.json')):null;
    const actions=[],scores=[],different=[];
    let count=0,error=0,oneStep=0;
    for(const [n,start] of starts.entries()){
      const env=simulate(key,start),run=[];
      let diff=false,dist=0;
      while(!env.done){
        const j=env.steps;
        for(const e of tick(env,version,tree))assert.ok(e.line>=0);
        assert.equal(env.steps,j+1);
        count++;
        run.push(env.action);
        if(expected){
          const ref=expected[n][j];
          if(!ref||env.action!==ref[0]||env.reward!==ref[1])diff=true;
          else env.state.forEach((x,k)=>{dist=Math.max(dist,Math.abs(x-ref[2+k]))});
        }
      }
      assert.deepEqual([env.steps,env.score],published[id][n],id+' published seed '+(n+1000));
      // Separately verify the integrator on each native state. This probe
      // never feeds its states or actions into the free-running experiment.
      if(key==='acro'&&expected){
        let before=start;
        for(const [action,reward,...after] of expected[n]){
          const probe=simulate(key,before);
          probe.step(action);
          assert.equal(probe.reward,reward);
          for(const [i,value] of after.entries())oneStep=Math.max(oneStep,Math.abs(value-probe.state[i]));
          before=after;
        }
      }
      if(diff||(expected&&env.steps!==expected[n].length))different.push(n+1000);
      error=Math.max(error,dist);
      actions.push(run);
      scores.push(env.score);
    }
    const mean=scores.reduce((x,y)=>x+y,0)/50;
    results[id]={steps:count,mean,sha256:hash(JSON.stringify([actions,scores]))};
    console.log(id,count,mean,'published 50/50',...(dir?['native disagreements',different,'state max',error,'one-step max',oneStep]:[]));
    if(key!=='acro'){
      assert.equal(different.length,0);
      assert(error<1e-12);
    }else{
      assert(oneStep<1e-12);
      if(version!=='initial')assert.equal(different.length,0);
    }
  }
}
const snapshot=new URL('./classic.json',import.meta.url);
if(process.argv.includes('--write')&&dir&&!process.exitCode)
  {
    const existing=read(snapshot);
    for(const key of Object.keys(existing))assert.deepEqual(results[key],existing[key]);
    fs.writeFileSync(snapshot,JSON.stringify(results,null,2)+'\n');
  }
if(fs.existsSync(snapshot))assert.deepEqual(results,read(snapshot));
