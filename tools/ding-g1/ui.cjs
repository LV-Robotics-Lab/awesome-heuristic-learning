// Exercise the public gallery route with networking limited to the local site.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{join}=require('node:path');
const [dir,base='http://127.0.0.1:8000/',local]=process.argv.slice(2);
const values=(file,tick,joint)=>{
  const row=fs.readFileSync(join(dir,file+'.bin'));
  const offset=(tick-1)*213;
  const get=k=>row.readDoubleLE((offset+k)*8);
  return {command:[0,29,58,87,116].map(k=>get(joint+k)),
    angle:get(145+7+joint)};
};
const widths=[320,375,390,430,768,820,825,900,1024,1280,1440,1920];
async function verify(browser,zh){
  const errors=[],outside=[];
  const page=await browser.newPage({viewport:{width:1390,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin===new URL(base).origin&&r.method()==='GET')return route.continue();
    if(r.method()!=='GET'||r.postData())outside.push([r.method(),u.hostname]);
    return route.abort();
  });
  const box=page.locator('.ding-g1'),q=s=>box.locator(s);
  const pos=n=>q('.dg-screen[data-pos="'+n+'"]').waitFor();
  const clock=async()=>Number(await q('.dg-screen').getAttribute('data-time'));
  const fit=async()=>{
    for(const width of widths){
      await page.setViewportSize({width,height:960});
      const bad=await box.evaluate(b=>{
        const get=s=>b.querySelector(s),r=s=>get(s).getBoundingClientRect();
        const fail=['.stage-head','.dg-tools','.dg-meter','.measure','.tools','.editor-head']
          .filter(s=>get(s).scrollWidth>get(s).clientWidth+2);
        if(r('.dg-ref').right>=r('.dg-time').left||r('.dg-time').right>=r('.dg-robot').left)fail.push('timer');
        if(r('.dg-joint').right>=r('.dg-status').left)fail.push('status');
        if(r('.dg-screen').height<185)fail.push('canvas');
        if(Array.from(get('.dg-meter').children).some(m=>m.clientWidth+2<m.scrollWidth))fail.push('metric');
        return fail;
      });
      assert.deepEqual(bad,[],width+' '+zh+' '+bad.join(','));
    }
    await page.setViewportSize({width:1390,height:960});
  };
  async function checkMotion(clip,tick,j){
    const key=clip+'-nominal';
    await q('.dg-jump').click();
    await pos(16);
    const prev=values(key,tick-1,j),v=values(key,tick,j);
    assert.equal(await clock(),4*(tick-1));
    assert.equal(await q('.dg-robot output').innerText(),prev.angle.toFixed(3)+' rad');
    assert.equal(await q('.dg-meter output').nth(1).innerText(),v.command[0].toFixed(3));
    await q('.dg-motors').click();
    assert.equal(await q('.dg-table tbody tr').count(),29);
    const cells=(await q('.dg-focus td').allTextContents()).slice(1);
    assert.deepEqual(cells,v.command.map((x,k)=>x.toFixed(k===2?1:4)));
    await q('.dg-close').click();
    await q('[data-version="raw"]').click();
    assert.equal(await q('.rv-raw select').inputValue(),'evaluator.py');
    assert.equal(await q('.rv-srcrow.rv-hot i').textContent(),'344');
    for(const name of ['policy_mimic_s0_real_v2.py','sim_env.py','contract.py','evaluator.py']){
      await q('.rv-raw select').selectOption(name);
      const text=await q('.rv-raw code').evaluateAll(nodes=>nodes.map(x=>x.textContent.trimEnd()).join('\n'));
      const src=fs.readFileSync(join(__dirname,'../../docs/lab/ding-g1',name),'utf8');
      assert.equal(text,src.split('\n').map(s=>s.trimEnd()).join('\n'));
    }
    await q('[data-version="guide"]').click();
    assert.match(await q('.rv-guide .rv-hot').innerText(),/29/);
    await q('[data-version="trace"]').click();
    for(const n of [17,19,20,21]){
      await q('.step').click();await pos(n);
      assert.equal(await clock(),4*(tick-1)+(n===21?1:0));
    }
    await q('.exec-button').click();
    const calls=await q('.exec-list code').allTextContents();
    assert.ok(calls.some(s=>s.includes('PolicyS0.step')&&s.includes('mj.mj_rne')));
    assert.ok(calls.some(s=>s.includes('G2DanceEnv.step')&&s.includes('mj.mj_step')));
    await q('.exec-button').click();
    await q('.rv-prev').click();await pos(20);assert.equal(await clock(),4*(tick-1));
    await q('.rv-end').click();
    await box.and(page.locator('[data-done="true"]')).waitFor();
    assert.equal(await clock(),clip==='demo'?3000:19160);
    assert.equal(await q('.dg-meter output').last().innerText(),clip==='demo'?'0.640':'14.467');
  }
  await page.goto(new URL((zh?'?lang=zh&dingClip=c2':'')+'#ding-g1',base).href,{waitUntil:'domcontentloaded'});
  if(zh){
    await q('.dg-back').click();await q('.reset').click();
  }
  await pos(1);
  assert.ok((await q('.dg-meter output').allTextContents()).every(s=>s==='—'));
  await q('.dg-slow').check();await q('.toggle').click();await pos(2);await q('.toggle').click();
  await q('.dg-slow').uncheck();
  await q('.dg-jump').click();await pos(16);await fit();
  await checkMotion('demo',375,22);
  await q('.dg-src').selectOption('c2');
  await q('.dg-load input').setInputFiles({name:'bad.npz',mimeType:'application/octet-stream',buffer:Buffer.alloc(510000)});
  await q('.dg-load output').filter({hasText:/mismatch|不匹配/}).waitFor();
  if(local&&!zh){
    await q('.dg-load input').setInputFiles(local);
    await q('.dg-load').waitFor({state:'hidden'});
    await q('.dg-joint').filter({hasText:'Right knee'}).waitFor();
    await checkMotion('c2',3445,9);
  }else await q('.dg-back').click();
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log(zh?'Chinese':'English',widths.length,'layouts passed');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--renderer-process-limit=1','--num-raster-threads=1','--enable-unsafe-swiftshader']});
  try{for(const zh of [false,true])await verify(browser,zh)}
  finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,900));process.exitCode=1});
