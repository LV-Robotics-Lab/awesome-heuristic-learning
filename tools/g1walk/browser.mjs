// HP_BROWSER=chrome node tools/g1walk/browser.mjs [site root]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:920},hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'#collection');
  const stats=await page.evaluate(async ()=>{
    const {load}=await import('./lab/g1walk/index.js');
    const t=await load({zh:false});
    const a=new Float64Array(19000*101);
    const d=t.data;
    let minH=Infinity,n=0;
    for(let i=0;i<19000;i++) {
      const it=t.tick();
      let ret;
      while(!(ret=it.next()).done) {
        if(ret.value.line!==n%21)throw Error('order');
        n++;
      }
      if(!!ret.value!==(i===18999))throw Error('duration');
      a.set([d.time,...d.ctrl,...d.qpos,...d.qvel],i*101);
      minH=Math.min(minH,d.qpos[2]);
    }
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',a.buffer))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const coords=[...d.qpos.slice(0,3)];
    t.model.delete();
    return [hash,minH,coords,n,t.raw.length];
  });
  console.log(stats);assert.equal(stats[0],'f65e5c21bfa648c683dee91f59dcfe15eee028e7bd1dd45a03d101003992b370');
  assert.equal(stats[3],399000);assert.equal(stats[4],816);
  const one=s=>page.locator(s);
  const time=t=>page.waitForFunction(t=>parseFloat(document.querySelector('.elapsed').textContent)>=t,t,{timeout:60000});
  for(const [lang,width] of [['en',1440],['zh',375],['en',320]]){
    await page.setViewportSize({width,height:820});
    await page.goto(base+'?lang='+lang+'#g1walk',{waitUntil:'domcontentloaded'});
    await one('.robot-view,.failure').first().waitFor({timeout:75000});
    assert.equal(await one('.failure').count(),0);
    await one('.stage').scrollIntoViewIfNeeded();
    assert.equal(await one('.compact').evaluate(e=>e.firstChild.textContent.length),816);
    assert.equal(await one('.listing .statement').count(),21);
    await one('.step').click();
    await one('.statement[aria-controls=note-g1walk-0]').click();
    await one('#note-g1walk-0 p').waitFor();
    await one('[data-version=guide]').click();
    assert.equal(await one('.listing .comment p').count(),21);
    await one('[data-version=raw]').click();
    assert.ok((await one('.compact').textContent()).includes('i==Q*&.1A7l]'));
    await one('[data-version=trace]').click();
    await one('.reset').click();
    assert.equal(await one('[data-auto]').getAttribute('aria-pressed'),'true');
    await one('.stage').scrollIntoViewIfNeeded();
    const active=async k=>one('.g1-key[data-key='+k+'][aria-pressed=true]').count();
    if(width===1440){
      // Tab clicks keep focus on the rail in Chromium.
      const tab=one('.lab-tabs a[aria-current]');
      await tab.focus();
      for(const [letter,dir] of [['w','UP'],['s','DOWN'],['a','LEFT'],['d','RIGHT']]){
        await page.keyboard.down(letter);
        assert.equal(await active(dir),1);
        await page.keyboard.up(letter);
        assert.equal(await active(dir),0);
      }
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      assert.equal(await active('SHIFT'),1);
      assert.equal(await active('UP'),1);
      await page.waitForFunction(()=>document.querySelector('.g1-command')?.textContent.includes('1.28'),null,{timeout:20000});
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await one('.reset').click();
      await page.keyboard.down('ArrowUp');
      assert.equal(await active('UP'),1);
      await time(2.3);
      assert.equal(await one('[data-drive]').getAttribute('aria-pressed'),'true');
      assert.ok(parseFloat(await one('.measure b').first().textContent())>.1);
      await page.keyboard.down('Shift');
      assert.equal(await active('SHIFT'),1);
      await page.keyboard.up('Shift');
      await page.keyboard.up('ArrowUp');
      assert.equal(await active('UP'),0);
      await page.keyboard.down('a');assert.equal(await active('LEFT'),1);
      await page.keyboard.up('a');
      await page.keyboard.press('Escape');
      assert.equal(await one('[data-auto]').getAttribute('aria-pressed'),'true');
    }else{
      await one('[data-key=SHIFT]').tap();
      assert.equal(await active('SHIFT'),1);
      await one('[data-key=UP]').tap();
      assert.equal(await one('[data-drive]').getAttribute('aria-pressed'),'true');
      await time(.75);
      assert.equal(await active('UP'),0);
      await one('[data-auto]').click();
      assert.equal(await active('SHIFT'),0);
    }
    await one('.toggle').click();
    assert.ok(await page.evaluate(()=>{
      const all=[...document.querySelectorAll('.stage-head,.measure,.watch,.g1-key,.g1-command')];
      const boxes=[...document.querySelectorAll('.g1-key,.g1-command,.home,.measure,.stage-head')].map(el=>el.getBoundingClientRect());
      return all.every(e=>e.scrollWidth<=e.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth+1&&
        boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.top>=b.bottom||a.bottom<=b.top||a.left>=b.right||a.right<=b.left));
    }),'G1 controls overlap at '+width);
    console.log('Commands, layout and 21 statements checked at',lang,width);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
