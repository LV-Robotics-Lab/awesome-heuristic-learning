// Check the public page, including saved intermediate poses and source bindings.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://127.0.0.1:4377/';
(async()=>{
  const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
    args:['--renderer-process-limit=1','--num-raster-threads=1','--enable-unsafe-swiftshader']});
  try{
    const page=await b.newPage({viewport:{width:1480,height:935},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/https:\/\/.*/,r=>r.abort());
    await page.goto(base+'?kbLayout=15&kbPolicy=990#kilobyte-libero');
    const $=s=>page.locator('.kilobyte-libero '+s);
    const at=i=>$('.rv-row[data-pos="'+i+'"].on').waitFor({state:'attached',timeout:50000});
    const pass=async expected=>{
      await $('.rv-end').click();await at(18);
      assert.equal(await $('.kb-phase').textContent(),expected);
      assert.match(await $('.kb-clock').textContent(),/^520 \/ 520/);
    };
    await at(1);
    await $('.step').click();await at(2);
    assert.match(await $('.rv-row.on output').textContent(),/1333 B/);
    await $('.kb-actions button').nth(0).click();await at(13);
    assert.match(await $('.kb-clock').textContent(),/^66 \/ 520/);
    await $('.exec-button').click();
    const paths=await $('#exec-calls').innerText();
    assert.match(paths,/run_controller/);assert.match(paths,/×25/);assert.match(paths,/exp/);
    await $('.exec-button').click();
    await $('.rv-row[data-pos="10"] button').click();await at(10);
    assert.match(await $('.kb-clock').textContent(),/^65 \/ 520/);
    await $('.kb-show').click();
    assert.equal(await $('.kb-bytes pre mark.kb-active').count(),7);
    assert.equal(await $('.kb-bytes pre mark.kb-pixel').count(),5);
    await $('.kb-bytes button').click();
    await $('.kb-photo').click();await $('.kb-photo.kb-large').waitFor();
    await $('.kb-photo').click();
    await pass('Pass');
    assert.equal(await $('.kb-stats output').nth(2).textContent(),'+2.00');
    await $('[data-version="raw"]').click();
    assert.equal(await $('.rv-raw select').inputValue(),'bookfix.py');
    assert.match(await $('.rv-raw pre').innerText(),/lzma\.decompress/);
    await $('[data-version="trace"]').click();
    await $('.kb-version').selectOption('994');await pass('Miss');
    assert.equal(await $('.kb-stats output').nth(2).textContent(),'-3.48');
    await page.setViewportSize({width:393,height:852});
    await $('.kb-group').selectOption('fresh');await $('.kb-layout').selectOption('17');
    assert.equal(await $('.kb-version').inputValue(),'990');
    await pass('Pass');
    assert.equal(await $('.rv-main').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    assert.deepEqual(errors,[]);
    console.log('Passed the paired policy, trace, inspector and fresh layout checks');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
