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
const suite={cart:['initial','improved'],mountain:['initial','improved']};
const results={};
for(const [key,versions] of Object.entries(suite)){
  const starts=read(path.join(root,key+'-resets.json'));
  assert.equal(starts.length,50);
  for(const version of versions){
    const id=key+'-'+version;
    const expected=dir?read(path.join(dir,id+'.json')):null;
    const actions=[],scores=[],different=[],deviations=[];
    let count=0,error=0;
    for(const [n,start] of starts.entries()){
      const env=simulate(key,start),run=[];
      let diff=false,dist=0;
      while(!env.done){
        const j=env.steps;
        for(const e of tick(env,version))assert.ok(e.line>=0);
        assert.equal(env.steps,j+1);
        count++;
        run.push(env.action);
        if(expected){
          const ref=expected[n][j];
          if(!ref||env.action!==ref[0]||env.reward!==ref[1])diff=true;
          else env.state.forEach((x,k)=>{dist=Math.max(dist,Math.abs(x-ref[2+k]))});
        }
      }
      if(diff||(expected&&env.steps!==expected[n].length))different.push(n+1000);
      if(dist>1e-12)deviations.push([n+1000,dist]);
      error=Math.max(error,dist);
      actions.push(run);
      scores.push(env.score);
    }
    const mean=scores.reduce((x,y)=>x+y,0)/50;
    results[id]={steps:count,mean,sha256:hash(JSON.stringify([actions,scores]))};
    console.log(id,count,mean,'differences',different,'state max',error,'>1e-12',deviations.length,deviations.slice(0,2));
    if(different.length||error>1e-12)process.exitCode=1;
  }
}
const snapshot=new URL('./classic.json',import.meta.url);
if(process.argv.includes('--write')&&dir&&!process.exitCode)
  fs.writeFileSync(snapshot,JSON.stringify(results,null,2)+'\n');
if(fs.existsSync(snapshot))assert.deepEqual(results,read(snapshot));
