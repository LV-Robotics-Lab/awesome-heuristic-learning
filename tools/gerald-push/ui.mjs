// Check the real table menu, Python source suspension and paired feedback.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-background-networking','--num-raster-threads=1']});
const base=process.env.BASE||'http://127.0.0.1:4216/';
const output=process.env.SNAPSHOTS;
if(output)await mkdir(output,{recursive:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  const el=q=>page.locator('.bench '+q);
  const ready=async()=>{
    await el('.step:enabled').waitFor({timeout:120000});
    await el('.exec-bar[data-cycle]').waitFor();
  };
  const snap=async name=>{
    if(output)await page.locator('.bench').screenshot({path:output+'/'+name+'.png'});
  };
  async function choose(key,value){
    await el('.table-'+key).selectOption(value);
    await ready();
    assert.equal(await el('.table-'+key).inputValue(),value);
  }
  async function finish(){
    await el('.pool-finish').click();
    await el('.pool-finish').waitFor({state:'hidden',timeout:120000});
    return el('.measure').innerText();
  }
  for(const lang of ['en','zh']){
    await page.setViewportSize({width:1360,height:940});
    await page.goto(new URL('?lang='+lang+'&task=cube&revision=gerald-strong&layout=1#kori-five',base).href);
    await ready();
    assert.equal(await el('.table-revision').inputValue(),'gerald-strong');
    assert.equal(await el('.table-revision optgroup').count(),3);
    assert.equal(await el('.table-layout option').count(),80);
    for(const width of [320,375,820,1360]){
      await page.setViewportSize({width,height:960});
      assert.ok(await el('.stage-head').evaluate(h=>h.scrollWidth<=h.clientWidth+1));
      await snap(lang+'-'+width);
    }
    assert.doesNotMatch(await el('.measure').innerText(),/Pass|Miss|通过|未通过/);
    await el('[data-version=raw]').click();
    const src=await el('.compact').evaluate(block=>block.firstChild.textContent);
    assert.equal(createHash('sha256').update(src).digest('hex'),
      'fd4e5d7773272c7966ea6fe8941c467950ff2a15e50e161aba463f97b3f42da1');
    assert.match(await el('.compact a:not([download])').getAttribute('href'),/push\/pose_src\.py$/);
    assert.equal(await el('.program-size').textContent(),'2,545 B');
    const bytes=await el('.compact a[download]').evaluate(async a=>{
      const r=await fetch(a.href);
      return Array.from(new Uint8Array(await r.arrayBuffer()));
    });
    assert.equal(bytes.length,2545);
    assert.equal(createHash('sha256').update(Buffer.from(bytes)).digest('hex'),
      '9ce4ab83c73602fea2efbc80e01086d29a9517f873354a1ad7afadb24479af7d');
    for(let i=0;i<3;i++)await el('.step').click();
    await page.waitForFunction(()=>document.querySelector('.bench .watch output')?.textContent.includes('pose_src.py · L'));
    const line=await el('.watch output').innerText();
    const focus=await page.evaluate(()=>[...CSS.highlights.get('piper-current')][0].toString());
    assert.equal(focus,src.split('\n')[Number(line.split(' · L')[1])-1]);
    assert.match(focus,/yield/);
    await snap(lang+'-python');
    await el('[data-version=trace]').click();
    await el('.kori-jump').click();
    await page.waitForFunction(()=>document.querySelector('.bench .kori-indicator')?.textContent.includes('0.4'),null,{timeout:120000});
    await ready();
    assert.equal(parseFloat(await el('.elapsed').innerText()),19.10);
    assert.equal(await el('.kori-jump').isVisible(),false);
    const gerald=await finish();
    await snap(lang+'-gerald');
    await choose('revision','strong');
    assert.equal(await el('.table-layout').inputValue(),'1');
    assert.equal(await el('.table-task').inputValue(),'cube');
    const shuai=await finish();
    await snap(lang+'-shuai');
    assert.match(gerald,/Pass|通过/);
    assert.match(gerald,/(Base tilt|底座倾角)\s*0\.0°/);
    assert.match(shuai,/(Base tilt|底座倾角)\s*180\.0°/);
    assert.match(shuai,/Miss|未通过/);
    console.log(lang,'verified',line,gerald.replaceAll('\n',' '),shuai.replaceAll('\n',' '));
    if(lang==='en'){
      await choose('layout','80');
      await choose('revision','gerald-clean');
      assert.equal(await el('.table-layout').inputValue(),'80');
      await choose('task','pen');
      assert.equal(await el('.table-revision').inputValue(),'gerald-clean');
      await choose('revision','gerald-mild');
      await choose('task','airpods');
      assert.equal(await el('.table-layout').inputValue(),'80');
      await choose('task','jepa');
      await choose('revision','push');
      assert.equal(await el('.table-layout option').count(),300);
      assert.equal(await el('.table-layout').inputValue(),'1');
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
