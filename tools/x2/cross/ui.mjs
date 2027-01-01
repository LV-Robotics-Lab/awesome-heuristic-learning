import assert from 'node:assert/strict';

// Called by tools/x2/ui.mjs in the real gallery after the two X2 examples.
export async function check({base,page,$,current,next,layout}){
  const choose=async (key,value)=>{
    await $('[data-x2='+key+']').selectOption(value);
    await $('.step:enabled').waitFor();
    assert.equal(await $('[data-x2='+key+']').inputValue(),value);
  };
  await page.goto('about:blank');
  await page.goto(new URL('?clip=unitree_g1&condition=hardware#cbwbt',base).href,{waitUntil:'domcontentloaded'});
  await $('.step:enabled').waitFor();
  assert.equal((await current()).x2.clip,'unitree_g1');
  assert.equal((await current()).x2.mode,'hardware');
  assert.equal(await $('.program-size').textContent(),'93,788 B');
  assert.equal(await $('.listing .statement').count(),33);
  const start=await current();
  assert.equal(start.x2.key,'E159');
  for(const w of [320,375,768,820,900,1050,1360])await layout(w);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const before=await $('.x2-robot').screenshot({animations:'disabled'});
  const keys=['E164','E165','C237','C240','C249','C251','C256','C309','C311','C323','C328',
    'C262','E169','E174','E177','E178','E182','E183','E189','E190','E192'];
  for(const key of keys){
    const a=await next(()=>$('.step').click());
    assert.equal(a.x2.key,key);
    if(key==='E190'||key==='E192'){
      assert.equal(a.time,'0.005 s');
      assert.notDeepEqual(a.pos.slice(0,93),start.pos.slice(0,93));
      assert.deepEqual(a.pos.slice(93),start.pos.slice(93));
    }else{
      assert.equal(a.time,'0.000 s');
      assert.deepEqual(a.pos,start.pos);
    }
    if(key==='C311'){
      await $('.exec-button').click();
      const calls=await $('#exec-calls').innerText();
      for(const text of ['Controller.act','Planner.act','estimator.f','plan.run','plan.advance'])assert.ok(calls.includes(text),text);
      await $('.exec-button').click();
      assert.ok(before.equals(await $('.x2-robot').screenshot({animations:'disabled'})),'No movement during planning');
    }
  }
  assert.ok(!before.equals(await $('.x2-robot').screenshot({animations:'disabled'})),'Physics changes the robot');
  await $('[data-version=raw]').click();
  const src=await $('.compact').textContent();
  for(const part of ['# controller/robot.h','# controller/plan.c','# robots/unitree_g1/robot.json','# cbwbt/evaluate.py'])assert.ok(src.includes(part),part);
  await $('.x2-source select').selectOption({label:'robot.json'});
  assert.ok(await $('.scrollcode').evaluate(e=>e.scrollTop>300));
  await $('[data-version=trace]').click();
  await $('.pool-finish').click();
  await page.waitForFunction(()=>!!framesX2.at(-1)?.x2.result);
  const final=await current();
  assert.equal(final.x2.result.done,1);
  assert.equal(final.x2.sim,2000);
  assert.equal(final.x2.hit,final.x2.pushAt);
  assert.ok(final.x2.shove.magnitude>0);
  assert.equal(final.x2.key,'E227');
  await $('.check-toggle').click();
  assert.ok((await $('#run-checks').textContent()).includes('54,000'));
  await $('.check-toggle').click();
  await choose('level','0');
  assert.equal((await current()).x2.level,0);
  for(const robot of ['unitree_g1','unitree_h1','t2','x2_ultra','engineai_pm01','booster_t1_29dof']){
    if(robot!=='unitree_g1')await choose('clip',robot);
    assert.equal((await current()).x2.clip,robot);
    await next(()=>$('.step').click());
    if(process.env.OUT)await $('.stage').screenshot({path:process.env.OUT+'/'+robot+'.png'});
    await $('.x2-align').click();
    assert.equal(await $('.x2-align').getAttribute('aria-pressed'),'true');
  }
  await choose('clip','squat_and_reach');
  assert.equal(await $('[data-x2=level]').count(),0);
  assert.equal((await current()).x2.key,'E159');
  assert.equal((await current()).x2.revision,91);
  assert.ok(!page.url().includes('level='));
  console.log('Cross-robot UI · six rigs, source, calls, simulated push and sensor timing verified');
}
