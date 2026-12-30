// Run once in a dedicated browser worker. No native traces enter the page.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4276/');
const out=process.argv[3]||'agendex-results';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' HTTP '+r.status())});
  await page.goto(new URL('lab/agendex/inputs/manifest.json',base).href);
  const source=`
    import {load} from '${new URL('lab/agendex/index.js',base)}';
    import {Runner} from '${new URL('lab/runner.js',base)}';
    try{
      const task=await load(),runner=new Runner(task);
      if(task.visual.shapes.length!==41||task.visual.environment.length!==32768*3)throw Error('Missing visual or cloud');
      const trials=[];
      for(const index of [20000,20001]){
        const frames=[];
        runner.reset(index);
        for(let t=0;t<=480;t++){
          // Every suspension must expose exactly the values already observed.
          while(runner.next()){
            const op=runner.event,info=task.detail().grasp;
            const [[,lift],[label]]=task.readout();
            if((label==='Pass'||label==='Miss')!==(op.line===9))throw Error('Early result '+t);
            const z=task.data.qpos[task.model.nq-5];
            if(!t&&op.line===0)runner.initialZ=z;
            if(lift!==((z-runner.initialZ)*1000).toFixed(1)+' mm')throw Error('Stale lift '+t);
            if(info.t!==t||!!info.control!==(op.line>=2))throw Error('Stale observation '+t);
            if(op.line===0)runner.seen=info.cloudPose;
            if(info.cloudPose!==runner.seen)throw Error('Changed cloud without observation');
          }
          const s=runner.state(),ops=s.trace.ops;
          if(!s.trace.complete||s.trace.seq!==t+1||s.done!==(t===480))throw Error('Trace lifecycle at '+t);
          const order=ops.map(op=>op.line).join(',');
          if(order!==(t===480?'0,1,2,3,4,5,9':'0,1,2,3,4,5,6,7,8'))throw Error('Line order at '+t);
          if(t<480&&ops[7].calls[0].n!==4)throw Error('Substeps at '+t);
          const cloud=task.cloud();
          if(cloud.length!==8192*3||!cloud.every(Number.isFinite))throw Error('Cloud');
          const mean=[0,0,0];
          for(let j=0;j<cloud.length;j++)mean[j%3]+=cloud[j]/8192;
          const calls=ops[2].calls.flatMap(c=>Array(c.n).fill(c.path.replace(/^tick › /,'')));
          if(calls.includes('Controller.step › Controller.plan')!==(t===0))throw Error('Plan calls');
          if(calls.includes('Controller.step › Controller.adapt')!==(t===222))throw Error('Adapt calls');
          if(calls.includes('Controller.step › Controller.correct')!==[199,222].includes(t))throw Error('Corrections');
          if(!!ops[4].calls?.some(c=>c.path.endsWith('mj_contactForce'))!==task.frame.touch)throw Error('Forces');
          frames.push({...task.frame,cloud_mean:mean,calls});
        }
        trials.push({index,frames,result:task.result()});
      }
      task.dispose();postMessage({trials});
    }catch(e){postMessage({error:String(e.stack||e)})}
  `;
  const receipt=await page.evaluate(script=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    const timer=setTimeout(()=>finish({error:'Browser run timed out'}),120000);
    function finish(value){
      clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);
      if(value.error)reject(Error(value.error));else resolve(value);
    }
    worker.onmessage=e=>finish(e.data);worker.onerror=e=>finish({error:e.message});
  }),source);
  for(const {index,frames,result} of receipt.trials){
    const best=index===20000?161:166;
    assert.equal(result.best,best);
    assert.equal(result.success,true);
    assert.equal(result.warnings,0);
    assert.equal(result.report.feasible,true);
    assert.equal(frames.length,481);
    await writeFile(join(out,'chrome-'+index+'.json'),JSON.stringify({index,frames,result,chrome:browser.version()}));
    console.log('Chrome',browser.version(),index,frames.length,best,result.report.gain,frames[480].lift_m);
  }
  const q=s=>page.locator(s);
  const cycle=(n,ops)=>q('.exec-bar[data-cycle="'+n+'"]'+(ops?'[data-operations="'+ops+'"]':''));
  const ready=async(n,ops)=>cycle(n,ops).waitFor({timeout:60000});
  async function checkSource(lines=[]){
    const found=await page.evaluate(()=>{
      const raw=document.querySelector('.compact'),node=raw.firstChild;
      if(raw.hidden||!node.data.startsWith('# cloud_grasp/policy.py\n'))throw Error('Missing policy');
      const positions=name=>[...(CSS.highlights.get(name)||[])].map(range=>{
        if(range.startContainer!==node||range.endContainer!==node)throw Error('Non-source range');
        const n=node.data.slice(0,range.startOffset).split('\n').length-1;
        if(range.toString()!==node.data.split('\n')[n])throw Error('Partial policy row');
        return n;
      });
      const output=document.querySelector('.watch output');
      return {focus:positions('piper-current'),recent:positions('piper-visits').sort((a,b)=>a-b),
        label:output.textContent,overflow:output.scrollWidth>output.clientWidth+1};
    });
    const last=lines.at(-1);
    assert.deepEqual(found.focus,last?[last]:[]);
    assert.deepEqual(found.recent,[...new Set(lines)].filter(i=>i!==last).sort((a,b)=>a-b));
    if(last)assert.equal(found.label,'policy.py · L'+last);
    assert.equal(found.overflow,false,'Clipped source location');
  }
  const shot=async name=>{
    if(process.env.HP_SCREENSHOTS)await q('.bench').screenshot({path:join(out,name+'.png')});
  };
  const fit=async()=>{
    for(const width of [1440,920,820,375,320]){
      await page.setViewportSize({width,height:860});
      const issues=await page.evaluate(()=>{
        const selectors=['.stage-head','.measure','.tools','.editor-head','.exec-bar','.ag-views','.exec-list','.scrollcode'];
        const over=selectors.filter(s=>{
          const el=document.querySelector(s);
          return el.clientWidth>0&&el.scrollWidth>el.clientWidth+2;
        });
        const btns=[...document.querySelectorAll('.grasp-jump,.pool-finish,.home')].filter(b=>!b.hidden);
        const rects=btns.map(el=>el.getBoundingClientRect()).sort((a,b)=>a.left-b.left);
        if(rects.some((r,i)=>i&&r.left<rects[i-1].right))over.push('buttons overlap');
        return over;
      });
      assert.deepEqual(issues,[],'Overflow at '+width+' px '+issues.join(', '));
    }
    await page.setViewportSize({width:1440,height:930});
  };
  await page.goto(new URL('#agendex',base).href,{waitUntil:'domcontentloaded'});
  await ready(0);
  assert.equal(await q('.seed select').inputValue(),'20000');
  await shot('start');await fit();
  for(let n=1;n<=3;n++){await q('.bench .step').click();await ready(1,n)}
  await q('.exec-button').click();
  assert.match(await q('.exec-list').textContent(),/Controller.step › Controller.plan › Arm.ik › Arm.fk/);
  await fit();
  await q('.exec-button').click();
  await q('[data-version="raw"]').click();
  await checkSource(receipt.trials[0].frames[0].control.lines);
  for(const n of [4,5,6,7,8,9,1]){
    await q('.step').click();
    await page.waitForFunction(n=>Number(document.querySelector('.listing .on b')?.textContent)===n,n);
    await checkSource(n===1?[]:receipt.trials[0].frames[0].control.lines);
  }
  await q('.grasp-jump').click();await ready(223,3);
  assert.equal(await q('.elapsed').innerText(),'1.850 s');
  assert.match(await q('.ag-grip-data').innerText(),/0.6605 → 0.6286/);
  await shot('grip');
  await q('.ag-grip-data summary').click();
  assert.match(await q('.ag-grip-data pre').innerText(),/763 +self.adapt/);
  await q('[data-version="raw"]').click();
  await checkSource(receipt.trials[0].frames[222].control.lines);
  await shot('original');
  await q('[data-version="trace"]').click();
  const pixels=()=>q('.robot-view').evaluate(c=>c.toDataURL().slice(-1024));
  const grip=await pixels();
  await q('.ag-views button').last().click();await shot('cloud');
  assert.notEqual(await pixels(),grip);
  await q('.ag-views button').last().click();
  await q('.pool-finish').click();await ready(481,7);
  assert.match(await q('.measure').textContent(),/161 \/ 121/);
  await q('.ag-views button').nth(1).click();await shot('arm');
  await q('.ag-views button').nth(2).click();await shot('lift');
  await q('.reset').click();await ready(0);
  await q('.seed select').selectOption('20001');
  await q('.grasp-jump').click();await ready(223,3);
  assert.match(await q('.ag-grip-data').innerText(),/0.6605 → 0.6605/);
  await q('.exec-button').click();
  assert.match(await q('.exec-list').textContent(),/Controller.correct › Arm.ik/);
  assert.match(await q('.exec-list').textContent(),/Controller.step › Controller.adapt/);
  await q('.exec-button').click();
  await q('.pool-finish').click();await ready(481,7);
  assert.match(await q('.measure').textContent(),/166 \/ 121/);
  await q('[data-version="raw"]').click();
  assert.match(await q('pre.compact').textContent(),/def step\(self, t, points, environment, q\)/);
  assert.match(await q('pre.compact').textContent(),/# cloud_grasp\/tri.json/);
  await q('[data-version="guide"]').click();await q('.guide-text').waitFor();
  await q('.check-toggle').click();await q('#run-checks').waitFor();
  await q('#lang').click();
  await page.waitForFunction(()=>document.documentElement.lang==='zh-CN');
  await q('.robot-view').waitFor({timeout:60000});
  await q('[data-version="trace"]').click();
  await ready(0);
  assert.equal(await q('.seed select').inputValue(),'20001');
  await q('.grasp-jump').click();await ready(223,3);
  await fit();
  await page.setViewportSize({width:375,height:900});await shot('mobile-zh');
  await q('[data-version="raw"]').click();
  await checkSource(receipt.trials[1].frames[222].control.lines);
  await q('[data-version="trace"]').click();
  await q('.toggle').click();
  await ready(481,7);assert.match(await q('.measure').textContent(),/通过166 \/ 121/);
  assert.deepEqual(errors,[]);
  console.log('Step, trace, reset, placement, replay to checkpoint, cloud, camera, raw source, guide, bilingual layout and playback passed.');
}finally{await browser.close()}
