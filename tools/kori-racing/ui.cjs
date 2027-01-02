// Match a decision and its displayed inputs against the independent Python packets.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const [dir,root='http://127.0.0.1:8000/',out]=process.argv.slice(2);
const seed=957407521;
const data=(s,v)=>fs.readFileSync(join(dir,s+'-'+v+'.bin'));
const get=(buffer,i)=>({
  pixels:Array.from(buffer.subarray((i-1)*758,(i-1)*758+192)),
  action:[0,1,2].map(k=>buffer.readDoubleLE((i-1)*758+710+8*k)),
  pose:[0,1,2].map(k=>buffer.readFloatLE((i-1)*758+734+4*k))
});
async function verify(browser,zh){
  const page=await browser.newPage({viewport:{width:1390,height:1000},reducedMotion:'reduce'});
  page.setDefaultTimeout(14000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const box=page.locator('.kori-racing'),q=s=>box.locator(s);
  const state=()=>box.evaluate(b=>{
    const el=s=>b.querySelector(s),txt=s=>el(s).textContent;
    return {n:+txt('.kr-time').split('/')[0],pos:+el('.rv-row.on').dataset.pos,code:txt('.rv-row.on code'),
      values:[...b.querySelectorAll('.kr-data output')].map(o=>o.textContent),
      log:txt('.exec-no'),stat:txt('.kr-stat'),cells:txt('.kr-scan output'),
      physics:el('.kr-car').dataset.pose.split(',').map(Number),index:+el('.kr-car').dataset.sensor,
      pixels:[...el('.kr-scan canvas').getContext('2d').getImageData(0,0,96,1).data].filter((_,i)=>i%4<2)};
  });
  const end=async()=>{
    await q('.rv-end').click();
    await box.filter({has:page.locator('.rv-row.on[data-pos="18"]')}).and(page.locator('[data-done="true"]')).waitFor();
  };
  const turn=async v=>{
    const raw=data(seed,v);
    let i=45;
    while(i<=1000&&Math.abs(get(raw,i).action[0])<.16)i++;
    await q('.kr-bend').click();
    await q('.rv-row.on[data-pos="5"]').waitFor();
    const e=await state(),ref=get(raw,i);
    assert.equal(e.n,i);
    assert.equal(e.index,i-1);
    assert.deepEqual(e.physics,get(raw,i-1).pose);
    assert.deepEqual(e.pixels,ref.pixels);
    assert.ok(e.log.includes('#'+i));
    assert.ok(e.code.includes('d.turn=clip'));
    assert.equal(Number(e.values[3].replace('−','-')),+ref.action[0].toFixed(2));
    for(const k of [1,2,4,5])assert.equal(e.values[k],'—','early output '+k);
    await q('[data-version="raw"]').click();
    assert.equal(await q('.rv-raw select').inputValue(),'driver.py');
    assert.equal(await q('.rv-srcrow.rv-hot i').textContent(),'24');
    for(const [key,path] of [['driver.py','driver.py'],['run.py','run.py']]){
      await q('.rv-raw select').selectOption(key);
      const source=await q('.rv-raw code').evaluateAll(nodes=>nodes.map(e=>e.textContent.trimEnd()).join('\n'));
      assert.equal(source,fs.readFileSync(join(__dirname,'../../docs/lab/kori-racing',path),'utf8').split('\n').map(s=>s.trimEnd()).join('\n'));
    }
    await q('[data-version="guide"]').click();
    assert.match(await q('.rv-guide section.rv-hot').innerText(),/0\.032/);
    await q('[data-version="trace"]').click();
    await q('.exec-button').click();
    const visits=await q('.exec-list code').allTextContents();
    assert.ok(visits.includes('step › drive › nearest'));
    await q('.exec-button').click();
    await q('.step').click();
    await q('.rv-row.on[data-pos="6"]').waitFor();
    assert.equal((await state()).values[1],'54.0');
    await q('.rv-prev').click();
    assert.deepEqual(await state(),e);
    return {i,raw};
  };
  const widths=[320,375,430,768,820,825,900,1024,1280,1440,1920];
  async function fit(phase){
    for(const width of widths){
      await page.setViewportSize({width,height:1000});
      const issues=await box.evaluate(b=>{
        const bad=[],rect=s=>b.querySelector(s).getBoundingClientRect();
        for(const q of ['.stage-head','.kr-data','.kr-modes','.kr-scan','.kr-trace','.measure','.tools','.editor-head']){
          const el=b.querySelector(q);
          if(el.scrollWidth>el.clientWidth+2)bad.push(q);
        }
        if(rect('.kr-scan').right>=rect('.kr-stat').left||rect('.kr-trace').right>=rect('.kr-time').left)bad.push('overlap');
        if(rect('.kr-scan').right>rect('.kr-scene').right||rect('.kr-scene').height<180)bad.push('canvas');
        return bad;
      });
      assert.deepEqual(issues,[],[width,zh,phase].join(','));
      if(out&&(width===320||width===1440))await box.screenshot({path:join(out,[phase,width,zh?'zh':'en'].join('-')+'.png')});
    }
  }
  await page.goto(new URL('?raceSeed='+seed+'&raceMode=4'+(zh?'&lang=zh':'')+'#kori-racing',root).href,{waitUntil:'domcontentloaded'});
  await q('.kr-track:enabled').waitFor();
  assert.equal(await q('.kr-track option').count(),100);
  const {raw}=await turn(4);
  await fit('bend');
  await q('.kr-slow').click();
  await q('.speed select').selectOption('0.25');
  await q('.toggle').click();
  await q('.rv-row.on[data-pos="6"]').waitFor();
  await q('.toggle').click();
  assert.equal((await state()).pos,6);
  await q('.kr-slow').click();
  await q('.speed select').selectOption('1');
  await end();
  await fit('end');
  const last=await state();
  assert.equal(last.n,843);assert.ok(last.stat.endsWith('915.70'));
  assert.deepEqual(last.physics,get(raw,843).pose);
  const final=get(raw,843);
  assert.deepEqual(last.pixels,final.pixels);
  assert.deepEqual(last.values.slice(3).map(str=>Number(str.replace('−','-'))),final.action.map(x=>+x.toFixed(2)));
  await q('.exec-button').click();
  const calls=await q('.exec-list code').allTextContents();
  assert.equal(calls.filter(x=>x.endsWith('› Box2D.motor')).length,4);
  assert.equal(calls.filter(x=>x.endsWith('› Box2D.Step')).length,1);
  await q('.exec-button').click();
  await q('.kr-map').click();
  await q('.kr-modes button[data-v="0"]').click();
  assert.equal(new URL(page.url()).searchParams.get('raceMode'),'0');
  await turn(0);
  await end();
  const v0=await state();
  assert.equal(v0.n,1000);assert.ok(v0.stat.endsWith('870.39'));assert.equal(v0.values[2],'—');
  assert.ok((await q('button[data-v="4"] output').textContent()).includes('843'));
  await q('.kr-track').selectOption('373961389');
  await end();
  assert.equal(new URL(page.url()).searchParams.get('raceMode'),'4');
  assert.equal(new URL(page.url()).searchParams.get('raceSeed'),'373961389');
  assert.ok(await q('.kr-modes button[data-v="0"]').isDisabled());
  assert.equal((await state()).n,1000);
  assert.deepEqual((await state()).physics,get(data(373961389,4),1000).pose);
  await q('.reset').click();
  await q('.rv-row.on[data-pos="15"]').waitFor();
  assert.equal((await state()).n,1);
  assert.deepEqual(errors,[]);
  console.log(zh?'zh':'en',2*widths.length,'layouts, native sensors, first turns, complete laps, calls, branch and reset passed');
  await page.close();
}
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--renderer-process-limit=1','--num-raster-threads=1']});
  try{for(const zh of [false,true])await verify(b,zh)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
