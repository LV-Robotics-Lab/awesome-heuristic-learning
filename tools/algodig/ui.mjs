// Exercise the actual gallery, including the shared source viewer and picker.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './server.mjs';

const work=resolve(process.argv[2]);
const read=f=>JSON.parse(readFileSync(resolve(work,f),'utf8'));
const expected=read('validation/expected.json'),custom=read('validation/custom.json');
const stats={layouts:[],inspectedStops:0,normal:0,reversed:0,inspectedModels:0,maxAbsBlockSumError:0};
await launch(work,async(page,base,version)=>{
  stats.browser=version;
  const failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  const stage=page.locator('.bench.algodig'),loc=s=>stage.locator(s);
  const pick=s=>loc(s).textContent(),click=s=>loc(s).click();
  const wait=async s=>{await page.waitForSelector('.algodig'+s,{timeout:30000})};
  const order=async(reverse=false)=>{
    await loc('.dig-order').selectOption(reverse?'reverse':'forward');
    await wait('[data-dig-order="'+(reverse?'reverse':'forward')+'"][data-cursor="-1"]');
  };
  const clip=async id=>{
    await loc('.dig-clip').selectOption(String(id));await wait('[data-dig-clip="'+id+'"][data-cursor="-1"]');
  };
  const finish=async()=>{
    await click('.rv-end');await wait('[data-done="true"]');
    assert.equal(await stage.getAttribute('data-dig-kind'),'pick');
  };
  const seek=async pos=>{
    await loc('.rv-seek').evaluate((input,pos)=>{input.value=String(pos);input.dispatchEvent(new Event('input'))},pos);
    await wait('[data-cursor="'+pos+'"]');
  };
  const checkPanel=async row=>{
    const values=await loc('.dig-bars>div').evaluateAll(nodes=>nodes.map(n=>[...n.querySelectorAll('button')].map(b=>b.title)));
    assert.equal(values.length,10);
    for(let i=0;i<10;i++)for(const j of [0,1]){
      const v=Number(values[i][j].split(' · ')[2]);
      assert.ok(Math.abs(v-row[j?'b':'a'][i])<1e-9,values[i][j]);
    }
  };
  const layout=async(label)=>{
    const issues=await stage.evaluate(root=>{
      const bad=[];
      for(const el of root.querySelectorAll('.dig-controls, .dig-row, .dig-terms button, .dig-summary, .dig-main, .dig-body, .dig-bars, .dig-bars>div, .dig-under, .dig-tabs, .dig-line, .stage-head, .editor-head, [data-dig-pane]')){
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height)continue;
        if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)
          bad.push([el.className||el.dataset.digPane,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]);
      }
      return bad;
    });
    assert.deepEqual(issues,[],label+' '+JSON.stringify(issues));
    stats.layouts.push(label);
  };
  const checkTerms=async(model,index)=>{
    const selector=model==='a'?'global_w':'time_w';
    await loc('.dig-bars>div').nth(index).locator('button').nth(+(model==='b')).click();
    assert.equal(await loc('.dig-name').inputValue(),selector);
    assert.equal(await loc('.dig-column').inputValue(),String(index));
    const parts=await loc('[data-amount]').evaluateAll(items=>items.map(el=>+el.dataset.amount));
    assert.equal(parts.length,model==='a'?1:4);
    const total=Number(await loc('[data-total]').getAttribute('data-total'));
    const error=Math.abs(parts.reduce((a,b)=>a+b,0)-total);
    assert.ok(error<1e-11);
    stats.maxAbsBlockSumError=Math.max(stats.maxAbsBlockSumError,error);
    stats.inspectedModels++;
  };
  const snapshot=async()=>{
    const status=await stage.evaluate(root=>{
      const active=root.querySelector('.rv-row.on'),ds=root.dataset;
      const info=root.querySelector('.exec-bar').dataset;
      const visibleMap=root.querySelector('.dig-map canvas').getBoundingClientRect().width>0;
      return {
        cursor:ds.cursor,visit:ds.digVisit,source:active?.dataset.source,file:ds.digFile,
        pos:active?.dataset.pos,line:ds.digLine,kind:ds.digKind,ops:info.operations,
        map:visibleMap?root.querySelector('.dig-map canvas').getAttribute('aria-label'):'',
        output:root.querySelector('.watch output').textContent,whole:root.querySelector('.dig-whole').textContent
      };
    });
    assert.equal(status.cursor,status.visit);
    assert.equal(status.source,status.file);
    assert.equal(status.pos,status.line);
    assert.equal(+status.ops,+status.visit+1);
    assert.ok(status.output&&status.output!=='—');
    if(!['a','b','pick'].includes(status.kind))assert.equal(status.whole,'—');
    return status;
  };
  const open=async(params)=>{
    await page.goto(base+'/?'+params+'#algodig',{waitUntil:'domcontentloaded'});
    await wait('[data-ready="true"]');
    assert.equal(await loc('.speech-picker').inputValue(),'algodig');
    assert.equal(await page.locator('.lab-tabs a[href="#algodig"]').count(),0);
    assert.ok((await page.locator('.lab-tabs [aria-current="page"]').first().getAttribute('href')).endsWith('#commands'));
  };
  await open('digClip=56');
  await layout('desktop-initial');page.setDefaultTimeout(10000);
  await click('.step');await wait('[data-dig-kind="gain"]');
  await click('.toggle');await page.waitForFunction(()=>+document.querySelector('.algodig').dataset.cursor>=2);
  await click('.toggle');
  const paused=await snapshot();await page.waitForTimeout(500);
  assert.deepEqual(await snapshot(),paused);
  await finish();await layout('desktop-scores');
  await checkPanel(expected[55]);
  await click('[data-dig=signal]');assert.equal((await snapshot()).kind,'regional');
  await click('[data-dig=scores]');assert.equal((await snapshot()).kind,'pick');
  assert.equal(await pick('.dig-whole'),'大学');assert.equal(await pick('.dig-regional'),'发展');
  console.log('Pause and finish passed');
  for(let i=0;i<28;i++){
    await seek(i);const s=await snapshot();
    if(i<25)assert.ok(s.map,s.kind);
    if([0,5,12,15,17,20,24].includes(i))await layout('desktop-'+s.kind);
    stats.inspectedStops++;
  }
  console.log('Checked all 28 stops');
  await checkTerms('b',6);
  await layout('desktop-weights');
  assert.ok((await pick('.dig-scalar')).includes('time_w[0, 6]'));
  await loc('.dig-number').fill('3935');await loc('.dig-number').press('Enter');
  await loc('.dig-number').blur();
  assert.ok((await pick('.dig-scalar')).includes('time_w[3935, 6]'));
  for(const n of ['center','scale','mix','mu','var']){
    await loc('.dig-name').selectOption(n);
    assert.ok((await pick('.dig-scalar')).startsWith(n+'['));
    await layout('desktop-'+n);
  }
  await click('[data-dig=scores]');await checkTerms('a',1);
  await click('.exec-button');
  const blockVisits=await loc('.exec-list li button').evaluateAll(bs=>bs.map((b,i)=>b.innerText.includes('pool › block')?i:-1).filter(i=>i>=0));
  assert.deepEqual(blockVisits,[18,20,21,22]);
  for(const [index,i] of blockVisits.entries()){
    if(index){await seek(27);await click('.exec-button')}
    await loc('.exec-list li button').nth(i).click();
    const s=await snapshot();
    assert.equal(+s.visit,i);assert.equal(s.kind,'block');
    assert.equal(Number(await stage.getAttribute('data-dig-block')),[-1,0,8,16][index]);
  }
  await click('[data-version=raw]');
  assert.equal(await loc('.rv-rawbar select').inputValue(),'temporal_pool.py');
  assert.equal(await pick('.rv-srcrow.rv-hot i'),'10');
  assert.ok((await loc('.rv-raw a').getAttribute('href')).endsWith('/temporal_pool.py#L10'));
  await click('[data-version=guide]');
  assert.ok((await pick('.rv-guide .rv-hot h4')).includes('Normalize'));
  await click('[data-version=trace]');
  await seek(17);
  await loc('.dig-group').selectOption('10');await loc('.dig-map canvas').click({position:{x:50,y:50}});
  assert.ok((await pick('.dig-under output')).includes(', 10,'));
  await click('.reset');await wait('[data-cursor="-1"]');
  assert.equal(await pick('.dig-regional'),'—');assert.equal(await loc('.rv-row.on').count(),0);
  await click('[data-dig=scores]');await click('.dig-jump');await wait('[data-done="true"]');
  await checkPanel(expected[55]);
  console.log('Checked sources, calls, weights and seek');
  for(const row of expected.filter(x=>x.reverse)){
    await clip(row.id);await finish();await checkPanel(row);stats.normal++;
    await order(true);await finish();await checkPanel(row.reverse);stats.reversed++;
    assert.equal(await loc('.rv-row[data-pos="50"].ran').count(),1);
    await seek(18);assert.equal((await snapshot()).kind,'reverse');
    await order(false);
  }
  await clip(450);await finish();
  assert.equal(await pick('.dig-whole'),'发展');assert.equal(await pick('.dig-regional'),'大学');
  await click('.dig-listen');await page.waitForFunction(()=>document.querySelector('.dig-wave i').hidden===false);
  await click('.dig-listen');
  console.log('All 13 examples and reversals passed');
  const requests=[];
  // Chromium can revalidate the site's favicon after history.replaceState.
  const knownIcons=await page.locator('link[rel=icon]').evaluateAll(nodes=>nodes.map(n=>n.href));
  const onRequest=r=>{
    if(r.method()==='GET'&&knownIcons.includes(r.url())&&!r.postData())return;
    requests.push(r.method()+' '+r.url());
  };
  page.on('request',onRequest);
  for(const row of custom){
    await loc('.dig-file').setInputFiles(resolve(work,'validation',row.id+'.wav'));
    await wait('[data-dig-clip="file"][data-cursor="-1"]');
    await finish();await checkPanel(row);
    assert.equal(await pick('.dig-truth'),'Local WAV');
  }
  await loc('.dig-file').setInputFiles({name:'bad.wav',mimeType:'audio/wav',buffer:Buffer.from('bad')});
  await wait(' .dig-alert:not([hidden])');
  assert.equal(await stage.getAttribute('data-done'),'true');
  page.off('request',onRequest);
  assert.deepEqual(requests,[]);
  assert.ok(!page.url().includes('digClip'));
  stats.custom=custom.length;stats.requestsFromLocalWAV=requests.length;
  await page.setViewportSize({width:375,height:844});
  console.log('Local WAV checks passed');
  await open('lang=zh&digClip=35&digReverse=1');
  await finish();assert.equal(await pick('.dig-whole'),'可能');assert.equal(await pick('.dig-regional'),'公司');
  for(const width of [320,375,412,820,850,1024,1440]){
    await page.setViewportSize({width,height:850});
    await seek(28);await layout('zh-'+width+'-scores');
    await checkTerms('b',2);await layout('zh-'+width+'-weights');
    await seek(17);await layout('zh-'+width+'-matrix');
  }
  await page.locator('.check-toggle').click();
  assert.equal(await page.locator('#run-checks').getAttribute('data-result'),'algodig/results.json');
  await loc('.speech-picker').selectOption('commands');
  await page.waitForFunction(()=>location.hash==='#commands'&&!new URLSearchParams(location.search).has('digClip'));
  assert.ok(!page.url().includes('digReverse'));
  await page.setViewportSize({width:375,height:844});
  await open('lang=en&digClip=56');await finish();await layout('en-phone-scores');
  await checkTerms('b',6);await layout('en-phone-weights');
  await seek(17);await layout('en-phone-matrix');
  assert.deepEqual(failures,[]);
  writeFileSync(resolve(work,'results/ui.json'),JSON.stringify(stats,null,2)+'\n');
  console.log(stats);
});
