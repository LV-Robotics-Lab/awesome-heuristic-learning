// Exercise the actual worker in the bilingual player, verify both cameras,
// and monitor motion, branch events and the independent score.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {start} from './chrome.mjs';

const [base='http://127.0.0.1:4216/',dir,scenes='impact',lang='en']=process.argv.slice(2);
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const issues=[];
  page.setDefaultTimeout(120000);
  if(dir)mkdirSync(dir,{recursive:true});
  page.on('pageerror',e=>{issues.push(e.message);console.error(e.stack.slice(0,420))});
  page.on('response',r=>{if(r.status()>=400&&/\/lab\//.test(r.url()))issues.push(r.url())});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-220))});
  await page.addInitScript(()=>{
    const Native=globalThis.Worker;
    window.Worker=class extends Native{
      constructor(...p){
        super(...p);
        this.addEventListener('message',({data:s})=>{
          if(s.error){console.error(s.error);window.err=s.error}
          if(!s.nero)return;
          if(s.nero.pixels)window.sensor=s.nero.pixels;
          if(s.start)window.startFrame=s;
          window.frame=s;
        });
      }
    };
  });
  const bench=page.locator('.bench.nero'),node=q=>bench.locator(q),click=q=>node(q).click();
  const wait=async fn=>{
    await page.waitForFunction('window.err || (window.frame && ('+fn+')(window.frame))',null,{timeout:360000});
    const message=await page.evaluate(()=>window.err);
    if(message)throw Error(message);
    await node('.nero-phase').waitFor();
  };
  const shot=async key=>{
    if(dir)await bench.screenshot({path:join(dir,lang+'-'+key+'.png')});
  };
  for(const key of scenes.split(',')){
    console.log('Start',lang,key);
    await page.goto(base+'?lang='+lang+'&task='+key+'#nero',{waitUntil:'domcontentloaded'});
    await wait(s=>s.start);
    await bench.scrollIntoViewIfNeeded();
    assert.equal(await node('.table-task').inputValue(),key);
    assert.equal(await node('.table-source').inputValue(),'nero');
    const start=await page.evaluate(()=>[...frame.pos]);
    console.log('Loaded',await page.evaluate(()=>[startFrame.shapes.length,startFrame.camera.cloth.length,startFrame.raw?.length]));
    await shot(key+'-start');
    await click('.step');await wait(s=>s.line>=0);
    assert.match(await node('.watch output').innerText(),/rad/);
    await click('.step');await wait(s=>s.time==='0.020 s');
    assert.equal(await page.evaluate(()=>frame.trace.ops.at(-1).calls.some(c=>c.path.includes('Motor.hold')&&c.path.includes('mj_step'))),true);
    await click('.nero-jump');await wait(s=>s.checkpoint||s.done);
    const [a,phase]=await page.evaluate(()=>[frame.nero,frame.time]);
    console.log('Checkpoint',phase,a.epoch||a.active,a.note,a.at);
    assert.equal(a.found,true);
    assert(a.photo?.grouped);
    if(key==='impact'){
      assert.equal(a.active,'Eraser');
      assert(a.note.includes('> 16 mm'));assert.equal(a.at.line,112);
    }
    await shot(key+'-stop');
    await click('[data-version=raw]');
    assert.equal(await node('.compact').evaluate(el=>el.firstChild.data),await page.evaluate(()=>startFrame.raw));
    assert.match(await node('.watch output').innerText(),/policy.py · L/);
    const sourceSpan=await page.evaluate(()=>Array.from(CSS.highlights.get('piper-current')||[]).map(r=>String(r)).join(''));
    assert.match(sourceSpan,/report\(/);
    await shot(key+'-source');
    await click('[data-version=trace]');
    const match=await node('.piper-camera canvas').evaluate(el=>{
      const c=el.getContext('2d'),data=c.getImageData(0,0,el.width,el.height).data;
      let i=0;
      return data.every((v,k)=>k%4===3||v===window.sensor[i++])&&i===sensor.length&&new Set(sensor).size>10;
    });
    assert(match);
    await click('.piper-camera');await shot(key+'-wrist');await click('.piper-camera');
    await click('.nero-angle');await shot(key+'-desk');
    await click('.nero-angle');await shot(key+'-grip');
    await click('.home');
    if(key==='impact'){
      await click('.step');await wait(s=>s.nero.phase==='rescan');
      assert.equal(await page.evaluate(()=>frame.time),phase);
      await click('.toggle');await wait(s=>parseFloat(s.time)>3.18);
      await click('.toggle');await page.waitForTimeout(130);
      const prev=await page.evaluate(()=>frame.time);await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>frame.time),prev);
      assert.notDeepEqual(await page.evaluate(()=>[...frame.pos]),start);
      for(const width of [834,390,320,1366]){
        await page.setViewportSize({width,height:904});
        await page.waitForTimeout(100);await shot(key+'-'+width);
        const test=await bench.evaluate(el=>{
          const buttons=Array.from(el.querySelectorAll('.stage-head select,.pool-finish,.home,.nero-angle,.nero-jump,.piper-camera,.nero-phase'))
            .map(b=>b.getBoundingClientRect()).filter(b=>b.width);
          const bad=buttons.some((a,i)=>buttons.slice(i+1).some(b=>Math.min(a.right,b.right)>1+Math.max(a.left,b.left)&&
            Math.min(a.bottom,b.bottom)>1+Math.max(a.top,b.top)));
          return [document.body.scrollWidth<=innerWidth,buttons.every(b=>b.left>=-1&&b.right<innerWidth+1),!bad];
        });
        assert.deepEqual(test,[true,true,true],width+' overlap '+test.join(','));
      }
    }
    await click('.pool-finish');await wait(s=>s.done);
    const result=await page.evaluate(()=>frame.nero.score);
    assert(result&&result.total>0);
    console.log('Complete',key,result.seconds,result.carried,result.total,result.two_pad_samples);
    if(dir)writeFileSync(join(dir,key+'.json'),JSON.stringify(result,null,2)+'\n');
    await shot(key+'-end');
    await click('.reset');await wait(s=>s.reset&&!s.checkpoint&&!s.start);
    assert.deepEqual(await page.evaluate(()=>[...frame.pos]),start);
    assert(await node('.piper-camera').isHidden());
    assert(await node('.nero-jump').isVisible());
  }
  assert.deepEqual(issues,[]);
}finally{await browser.close()}
