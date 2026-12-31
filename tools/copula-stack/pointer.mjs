// Compare real mouse gestures on the pinned source with scheduled pointer
// inputs in the gallery. Compare the public historical observations separately.
import {open} from './server.mjs';
import {reference} from './reference.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [docs,letters,out,subset]=process.argv.slice(2);
assert(docs&&letters&&out);
const files=reference(letters);
const text=files.get('/test-letter-drag.mjs').toString();
const observations=JSON.parse(files.get('/pointer.json'));
const {page,site,errors,version,close}=await open(docs,820,480,files);
const report={browser:version,canvas:[820,480],seed:3632321,baselineCommit:observations.baselineCommit,rows:[]};
try{
  await page.goto(site+'/camera-test.html');
  report.engine=await page.evaluate(async()=>{
    const [{physics},{PlaygroundView},{createTask},{Runner},{Simulation},{seeded},{letterCamera},author]=await Promise.all([
      import('/lab/solve/index.js'),import('/lab/copula/stack/live/letter-hand.js'),
      import('/lab/copula/stack/task.js'),import('/lab/runner.js?v=traffic1'),
      import('/src/physics.js'),import('/src/challenge.js'),import('/src/letter-camera.js'),import('/src/letter-hand.js')]);
    const engine=await physics(),mj=await physics();
    const scene=document.querySelector('canvas');
    document.querySelector('.stack-drop').id='dropTarget';
    const original=new author.PlaygroundView(scene,()=>{});
    const other=scene.cloneNode();
    other.style.cssText='position:fixed;left:0;top:0;width:820px;height:480px;pointer-events:none;z-index:-1';
    document.body.prepend(other);
    const gallery=new PlaygroundView(other,()=>{});
    await Promise.all([original.ready,gallery.ready]);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    window.begin=(single,collision)=>{
      const raw=new Simulation(engine,'jepa_arrange','JEPA',seeded(3632321),{mode:'rgb',limit:25000});
      raw.manual=true;
      original.bind(raw,false);
      if(!single)letterCamera(raw,original);
      original.frame('top');
      const index=collision?59:58;
      const task=createTask(mj,gallery,{index,single},en=>en,{});
      gallery.frame('top');
      const s=task.sim,runner=new Runner(task);
      const calls=[],samples=[],delta={};
      let n=0,last='ready',misses=0;
      const snapshot=a=>({tick:a.count,time:+a.time.toFixed(3),phase:a.phase,placed:a.placed,
        visible:a.eye.visible,reason:a.failed||null,done:a.done});
      function compare(k,a,b){
        const rec=delta[k]??={n:0,unequal:0,maximum:0};
        if(a.length!==b.length)throw Error(k+' vector length');
        rec.n+=a.length;
        for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
          const mismatch=Math.abs(a[i]-b[i]);
          rec.unequal++;rec.maximum=Math.max(rec.maximum,mismatch);
          rec.first??={tick:s.count,i,a:a[i],b:b[i]};
        }
      }
      function physicalTick(){
        raw.advance(1);
        while(runner.next()){
          if(runner.event.key==='cursor'){
            const d=raw.drag,c=s.drag;
            calls.push({tick:s.count,drag:d?[d.i,d.x,d.y]:null,scheduled:c?[c.i,c.x,c.y]:null});
          }
        }
        if(!raw.done||s.count===raw.count){
          for(const [k,name] of [['controls','ctrl'],['applied','xfrc_applied'],['qpos','qpos'],['qvel','qvel']])
            compare(k,raw.data[name],s.data[name]);
          n++;
        }
        if(last==='grasp'&&raw.phase==='recover')misses++;
        last=raw.phase;
      }
      window.walk=t=>{
        const end=Math.round(500*t);
        while(raw.count<end&&!raw.done&&!runner.done)physicalTick();
        while(raw.count<end&&!raw.done)raw.advance(1);
        while(s.count<end&&!runner.done)while(runner.next()){}
        // Synchronize the meshes before the pointer raycast. The camera
        // reads only the original RGB buffers when requested by the policy.
        for(const v of [original,gallery]){
          v.sync();v.scene.updateMatrixWorld(true);v.camera.updateMatrixWorld(true);
        }
        if(end){
          const a=snapshot(raw),b=snapshot(s);
          samples.push({raw:a,scheduled:b});
        }
      };
      window.walk(0);
      window.done=()=>{
        const result={calls,n,delta,samples,raw:{...snapshot(raw),misses,success:raw.success},scheduled:task.record.result};
        runner.clear();raw.dispose();task.dispose();
        return result;
      };
    };
    return engine.mj_versionString();
  });
  const mouse=page.mouse;
  const walk=t=>page.evaluate(t=>window.walk(t),t);
  const {x,y,width,height}=await page.locator('#dropTarget').locator('..').locator('canvas').boundingBox();
  const scale=height/(2*(Math.max(1.52,1.07*height/width/.55)-.005)*Math.tan(31*Math.PI/360));
  const point=(u,v)=>[x+width/2+u*scale,y+height/2+(.048-v)*scale];
  async function drag(from,to,end,bend,via){
    await mouse.move(...point(...from));await mouse.down();
    if(bend){await mouse.move(...point(...bend),{steps:6});await walk(via)}
    await mouse.move(...point(...to),{steps:6});await walk(end);await mouse.up();
  }
  for(const label of subset?subset.split(','):['recovery','baseline','collision']){
    const single=label==='baseline',collision=label==='collision';
    await page.evaluate(args=>window.begin(...args),[single,collision]);
    // Parse only time and XY literals from the verified upstream driver.
    const sequence=collision?
      text.slice(text.indexOf('if(collision){'),text.indexOf('}else{')):
      text.slice(text.indexOf('}else{'),text.indexOf("await page.keyboard.up('Shift')"));
    await page.keyboard.down('Shift');
    await walk(14.54);
    const commands=[...sequence.matchAll(/^\s*await (drag|walk)\(([-\d., \[\]]+)\)$/gm)];
    assert.equal(commands.length,collision?4:5);
    for(const [,name,input] of commands){
      const args=JSON.parse('['+input.replace(/([,\[])(-?)\./g,'$1$20.')+']');
      await (name==='drag'?drag:walk)(...args);
    }
    await page.keyboard.up('Shift');
    for(const t of [19.01,19.15,24,32.798,50])await walk(t);
    const row=await page.evaluate(()=>window.done());
    const expected=observations[label].samples;
    assert.equal(expected.length,row.samples.length);
    row.historicalDifferences=[];
    for(let k=0;k<expected.length;k++){
      const [time,phase,placed,visible,state]=expected[k];
      const a=row.samples[k].scheduled;
      const actual=[a.time,({retry:'recover'})[phase.toLowerCase()]||phase.toLowerCase(),
        a.placed+' / 4',a.visible+' / 4 pairs',a.done?a.reason?'Miss':'Done':'Paused'];
      const orig=[Number(time.slice(3)),a.phase,placed,visible,state];
      if(JSON.stringify(actual)!==JSON.stringify(orig))
        row.historicalDifferences.push({k,expected:expected[k].slice(0,5)});
    }
    report.rows.push({label,...row});
    writeFileSync(out,JSON.stringify(report,null,2)+'\n');
    console.log(label,row.raw.time,row.raw.success,row.scheduled.time,row.scheduled.aligned,
      row.historicalDifferences.length,'historical changes',row.delta.controls.unequal,'control values differ');
    assert.deepEqual(errors,[]);
  }
}finally{await close()}
