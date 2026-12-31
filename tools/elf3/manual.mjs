// Local perturbation diagnostic. A key schedule controls the original viewer
// Controls class, with no access to Gate A or any of its random seeds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)('playwright');
const [checkout,site='http://127.0.0.1:4305/']=process.argv.slice(2);
assert(checkout,'Provide the path to the original checkout');
const root=new URL(site).href;
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(root).hostname))throw Error('Local server only');
const pins=JSON.parse(readFileSync(new URL('../../docs/lab/elf3/pins.json',import.meta.url)));
const content=Object.fromEntries(Object.keys(pins.files).map(k=>[k,readFileSync(resolve(checkout,k)).toString('base64')]));
const plan={ticks:2400,keys:{200:'WW',425:'Q',535:'E',620:'A',760:'D',800:'M',860:'2]P',1270:'M',1330:'S',
  1400:'1[[P',1510:'M',1640:'M',1740:' ',1900:'M',2000:'3]P'}};
const native=execFileSync(process.env.PYTHON||'python3',[fileURLToPath(new URL('manual.py',import.meta.url)),checkout],
  {input:JSON.stringify(plan),maxBuffer:6500000});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--disable-background-networking','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.route(root+'elf3-manual',r=>r.fulfill({status:200,body:native,contentType:'application/octet-stream'}));
  await page.goto(root+'lab/calls.js');
  const result=await page.evaluate(async({root,content,plan})=>{
    const files=Object.fromEntries(Object.entries(content).map(([k,b])=>[k,Uint8Array.from(atob(b),c=>c.charCodeAt(0))]));
    const {load}=await import(root+'lab/elf3/index.js');
    const {Runner}=await import(root+'lab/runner.js');
    const task=await load({zh:false,signal:new AbortController().signal,options:{number:0,files}});
    const native=new Float64Array(await (await fetch(root+'elf3-manual')).arrayBuffer());
    const runner=new Runner(task);
    const {elfModel:m}=task.visual,waist=m.bodies.indexOf('waist_z_link');
    let motor=0,keys=0,pulses=0,sum=0,base=0,angle=0,torque=0,force=0;
    const mus=new Set(),levels=new Set(),callsSeen={};
    for(let tick=0;tick<plan.ticks&&!runner.done;tick++){
      const chars=plan.keys[tick]||'';
      task.drive(chars);
      while(runner.next()){
        const s=task.detail().elf;
        const calls=runner.ops.at(-1).calls||[];
        for(const c of calls){
          const name=c.path.split(' › ').at(-1);
          callsSeen[name]=(callsSeen[name]||0)+c.n;
        }
        if(calls.some(c=>c.path.endsWith(' › Controls.key')))keys++;
        if(!calls.some(c=>c.path.endsWith(' › mj_step2')))continue;
        const d=task.data,offset=motor*114;
        const loads=Array.from(d.xfrc_applied.subarray(6*waist,6*waist+2));
        if(s.motor!==motor+1||loads.some((f,i)=>f!==s.force[i]))throw Error('Stale motor or push');
        if(!m.pads.every(id=>task.model.geom_friction[3*id]===s.mu)||task.model.geom_friction[3*m.floor]!==s.mu)
          throw Error('Friction change did not reach physics');
        const fields=[...d.qpos,...d.qvel,...d.ctrl,...s.cmd,s.direction,s.magnitude,s.mu,...s.force];
        if(fields.length!==114||offset+fields.length>native.length)throw Error('Frame count');
        fields.forEach((x,i)=>{
          const diff=Math.abs(native[offset+i]-x);
          if(!Number.isFinite(diff))throw Error('Non-finite data');
          if(i<3)base=Math.max(base,diff);
          if(i>=7&&i<38){sum+=diff*diff;angle=Math.max(angle,diff)}
          if(i>=75&&i<106)torque=Math.max(torque,diff);
          if(i>=106&&i<112&&diff!==0)throw Error('Command mismatch at '+motor+' / '+i);
          if(i>=112)force=Math.max(force,diff);
        });
        const actual=Math.hypot(...loads);
        if(actual){
          pulses++;levels.add(Math.round(actual));
          if(Math.abs(actual-s.magnitude)>1e-8)throw Error('Incorrect waist force');
        }
        mus.add(s.mu);motor++;
      }
    }
    if(motor*114!==native.length)throw Error('Incomplete native comparison');
    runner.reset();
    const reset=task.detail().elf;
    if(reset.motor||reset.force.some(Boolean)||reset.mu!==.8||reset.cmd.some(Boolean)||task.data.time!==0)
      throw Error('Incomplete reset');
    task.close();
    return {motor,keys,pulses,callsSeen,levels:[...levels],mu:[...mus],maxRootMetres:base,
      maxJointRad:angle,rmsJointRad:Math.sqrt(sum/(motor*31)),maxControlNm:torque,maxPushComponentN:force};
  },{root,content,plan});
  console.log(JSON.stringify(result,null,2));
  assert.equal(result.keys,Object.values(plan.keys).join('').length);
  assert.equal(result.motor,2*plan.ticks);
  assert.equal(result.pulses,450);
  for(const name of ['HeuristicWalk.step','HeuristicWalk.estimate','Environment._outer_loop','Environment.step'])
    assert.equal(result.callsSeen[name],plan.ticks,name);
  for(const name of ['Disturbances.apply','Disturbances.impact','Environment._motor_loop','mj_step1','mj_step2','inverse','Leg.moments'])
    assert.equal(result.callsSeen[name],result.motor,name);
  assert.equal(result.callsSeen['Controls.key'],result.keys);
  assert.deepEqual(result.levels,[80,60,100]);
  assert.deepEqual(result.mu,[.8,1,1.15,.45,.65]);
}finally{await browser.close()}
