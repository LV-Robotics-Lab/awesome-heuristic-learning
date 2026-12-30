import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const b=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:['--enable-unsafe-swiftshader']});
const errors=[];
const base=process.argv[2]||'http://127.0.0.1:4216/',dest=process.env.SNAPSHOTS;
if(dest)await mkdir(dest,{recursive:true});
try{
  const p=await b.newPage({viewport:{width:1400,height:980},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  const $=s=>p.locator('.bench '+s);
  const snap=async key=>{if(dest)await p.locator('.bench').screenshot({path:dest+'/'+key+'.png'})};
  const ready=async ()=>{
    await $('.step:enabled').waitFor({timeout:90000});
    await $('.exec-bar[data-cycle]').waitFor();
  };
  for(const zh of [false,true]){
    await p.goto(new URL((zh?'?lang=zh':'')+'#jepa999',base).href);
    await ready();
    await p.locator('.lab-note .contact-probe').click();await p.waitForURL(/fixture=probe/);
    await ready();
    assert.equal(await $('.table-layout option').count(),100);
    for(const task of zh?['push']:['push','letters','cube','bud','marker']){
      if(task!=='push'){await $('.table-task').selectOption(task);await ready()}
      await $('.toggle').click();
      await $('.pool-finish').waitFor({state:'hidden',timeout:55000});
      const read=await $('.measure').innerText();
      console.log(task,zh,read.replaceAll('\n',' '));assert.match(read,/Yes|是/);
      await snap((zh?'zh-':'en-')+task);
      if(task==='push'){
        for(const width of [320,390,820]){
          await p.setViewportSize({width,height:980});
          await snap((zh?'zh-':'en-')+width);
          assert.ok(await $('.stage-head').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
        }
        await p.setViewportSize({width:1400,height:980});
        await $('.reset').click();await $('.pool-finish').waitFor();
        await $('.step').click();await p.waitForFunction(()=>document.querySelector('.exec-bar')?.dataset.operations==='1');
        await $('.table-layout').selectOption('100');await ready();
        await $('.pool-finish').click();await $('.pool-finish').waitFor({state:'hidden'});
        assert.match(await $('.measure').innerText(),/Yes|是/);
      }
    }
    await p.locator('.lab-note .contact-probe').click();await p.waitForURL(u=>!u.searchParams.has('fixture'));
    await ready();
    assert.equal(await $('.table-layout option').count(),8);
  }
  assert.deepEqual(errors,[]);
}finally{await b.close()}
