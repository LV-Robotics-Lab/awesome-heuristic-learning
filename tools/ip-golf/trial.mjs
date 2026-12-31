// Confirm the manual input and the restored main run with separate WASM instances.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {ask,fresh,site,launch} from './context.mjs';
const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('trial.mjs native-trials.json trials.csv');
const trials=JSON.parse(await readFile(src,'utf8'));
const {browser,page,errors}=await launch();
const data=[];
try{
  await page.goto(new URL('lab/ip-golf/release.json',site).href);
  await fresh(page);
  const files=(await ask(page,{kind:'sources'})).files;
  let current=null,official=[];
  for(const item of trials){
    const {seed,step,command:strength}=item;
    if(seed!==current){
      official=[];
      const first=await ask(page,{kind:'reset',seed});
      official.push(first[0].data);
      current=seed;
    }
    let at=official.length-1;
    // Some trials deliberately select a past step of the current episode.
    while(at<step){
      const ops=await ask(page,{kind:'advance',target:Math.min(step,at+60)});
      const steps=ops.filter(op=>op.key==='sensor');
      assert(steps.length>0);
      official.push(...steps.map(op=>op.data));
      at+=steps.length;
    }
    const start=await ask(page,{kind:'branch',seed,step,strength});
    assert.equal(start.length,5);
    assert.deepEqual(start[0].data,official[step]);
    assert.deepEqual(start.at(-1).path,['Session.segment','Session.override']);
    assert(files['bridge.py'].split('\n')[start.at(-1).line-1].includes('action[0] = self.substitute'));
    let n=step,act=start[3].data,motor=start[4].data[1],term,health,obs,score,judge;
    const seq=[];
    while(judge==null){
      const events=await ask(page,{kind:'advance',target:Math.min(n+48,1000),trial:true});
      assert(events.length>0);
      for(const o of events){
        assert.notEqual(o.key,'manual');
        if(o.key==='action')act=motor=o.data;
        if(o.key==='motor')assert.equal(motor,o.data);
        if(o.key==='sensor')obs=o.data;
        if(o.key==='health')health=o.data;
        if(o.key==='limit')term=o.data[2];
        if(o.key==='reward'){
          assert.equal(o.data[0],++n);
          score=o.data[1];
          seq.push([act,motor,...obs,...health,term]);
        }
        if(o.key==='judge')judge=o.data;
      }
    }
    assert.equal(judge,score>=950);
    assert.equal(n,item.steps);
    assert.equal(score,item.ret);
    assert.equal(judge,item.success);
    let maxObs=0,maxMotor=0;
    for(let i=0;i<seq.length;i++){
      const a=item.affected[i],b=seq[i];
      assert.deepEqual(a.slice(6),b.slice(6));
      assert.equal(b[1],i?b[0]:strength);
      maxMotor=Math.max(maxMotor,Math.abs(a[1]-b[1]));
      for(let j=2;j<6;j++)maxObs=Math.max(maxObs,Math.abs(a[j]-b[j]));
    }
    if(at<1000){
      const check=await ask(page,{kind:'advance',target:at+1});
      assert.deepEqual(check[0].data,official[at]);
      const end=check.find(op=>op.key==='sensor').data;
      official.push(end);
      if(step===at)assert.equal(check.find(o=>o.key==='action').data,start[3].data);
    }
    const r={seed,decision:step+1,original_command:start[3].data,manual_command:strength,
      native_steps:item.steps,chrome_steps:n,native_return:item.ret,chrome_return:score,
      native_success:+item.success,chrome_success:+judge,terminated:+health[1],truncated:+term,
      native_end_angle:item.affected.at(-1)[3],chrome_end_angle:seq.at(-1)[3],max_command_delta:maxMotor,max_obs_delta:maxObs};
    data.push(r);
    console.log(r.seed,r.decision,r.manual_command,n,score,judge,maxObs);
  }
  assert.deepEqual(errors,[]);
  const fields=Object.keys(data[0]);
  await writeFile(out,[fields.join(','),...data.map(r=>fields.map(k=>r[k]).join(','))].join('\n')+'\n');
}finally{await browser.close()}
