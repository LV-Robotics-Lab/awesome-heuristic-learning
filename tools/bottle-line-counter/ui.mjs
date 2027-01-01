// Run on the complete static site after the shared navigation hooks land.
import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {browserRun} from './serve.mjs';
const save=process.argv[2];
if(save)mkdirSync(save,{recursive:true});
await browserRun(async(page,base,version)=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  const shell=page.locator('.bench.bottle-counter');
  const at=s=>shell.locator(s);
  const shot=async(name,selector=shell)=>{
    if(save)await selector.screenshot({path:save+'/'+name+'.png',timeout:4300});
  };
  const wait=async(k,line,total)=>page.waitForFunction(([k,line,total])=>{
    const s=document.querySelector('.bottle-counter');
    return s?.dataset.frame===String(k)&&(!line||s.dataset.line===String(line))&&
          (total===undefined||Number(s.querySelector('.bc-count').innerText)===total);
  },[k,line,total],{timeout:9400});
  const slide=async n=>at('.bc-frame-control input').evaluate((slider,n)=>{
    slider.value=n+1;slider.dispatchEvent(new Event('input',{bubbles:true}));
  },n);
  async function load(lang){
    await page.goto(base+'/'+(lang==='zh'?'?lang=zh':'')+'#bottle-line-counter');
    try{
      await at('.bc-next:enabled').waitFor({timeout:9500});
    }catch(e){
      console.error('missing',page.url(),await page.locator('.bc-wait,.stage-error,.lab-error').allTextContents(),errors);
      throw e;
    }
    assert.equal(await page.locator('.lab-tabs a[aria-current]').innerText(),lang==='zh'?'计算机视觉':'Computer vision');
    assert.equal(await at('.image-picker').inputValue(),'bottle-line-counter');
    assert.equal(await at('.image-picker option').count(),4);
    assert.equal(await page.locator('.lab-tabs a[href="#bottle-line-counter"]').count(),0);
  }
  async function sizes(lang){
    for(const width of [1460,1200,900,830,799,390,340,320]){
      await page.setViewportSize({width,height:930});
      // Layout and the editor's ResizeObserver run after a viewport change.
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      const checks=await shell.evaluate(el=>{
        const names=['.stage-head','.editor-head','.bc-score','.bc-cards','.bc-frame-control','.watch','.version','.tools','.bc-card','.bc-card span'];
        const dimensions=node=>[node.clientWidth,node.scrollWidth,node.clientHeight,node.scrollHeight];
        const overflow=names.flatMap(s=>Array.from(el.querySelectorAll(s)).filter(n=>n.clientWidth>0&&
          (n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2)).map(n=>[s,...dimensions(n)]));
        const frame=el.querySelector('.bc-frame').getBoundingClientRect();
        const win=el.querySelector('.bc-code').getBoundingClientRect();
        const active=el.querySelector('.bc-code .on').getBoundingClientRect();
        if(active.bottom>win.bottom+1||active.top<win.top-1)overflow.push(['active',active.top-win.top,active.bottom-win.bottom]);
        for(const code of el.querySelectorAll('.listing code'))if(!/[a-z]/i.test(code.textContent))
          throw Error('Missing source expression');
        return {frame:[frame.width,frame.height],overflow};
      });
      console.log(lang,width,JSON.stringify(checks));
      assert.deepEqual(checks.overflow,[],lang+' '+width);
      if(checks.frame[0]<250||checks.frame[1]<84)throw Error('Camera size at '+width);
      if([1460,900,390,320].includes(width))await shot(lang+'-'+width);
    }
    await page.setViewportSize({width:1460,height:930});
  }
  await load('en');
  await page.waitForFunction(()=>Number(document.querySelector('.bottle-counter')?.dataset.frame)>1);
  await at('.toggle').click();
  await at('.reset').click();await wait(0,119,0);
  assert.equal(await at('.bc-visible').textContent(),'4');
  await at('.bc-jump').click();await wait(40,113,1);
  assert.match(await at('.bc-amount').textContent(),/7\.893/);
  await sizes('en');
  await at('.bc-taps').click();await shot('samples');
  await at('.exec-button').click();
  assert.equal(await at('.exec-list li').count(),Number(await shell.getAttribute('data-op'))+1);
  const order=await at('.exec-list li code').allTextContents();
  assert.deepEqual(order.slice(0,5),['main › scan','main › scan','main › scan','main › scan','main › finish']);
  assert(order.includes('main › finish › add'));
  await at('.exec-list li button').first().click();
  await wait(40,12,0);assert.equal(await at('.bc-visible').textContent(),'0');
  await at('.step').click();await wait(40,27,0);
  await at('.bc-code .statement[title="core.c · L113"]').click();
  await wait(40,113,1);assert(await at('.bc-detail').isVisible());
  await at('.step').click();
  await at('[data-bc-view=guide]').click();
  assert.equal(await at('.bc-guide section').count(),14);
  await at('.bc-rules').click();
  assert.equal(await at('.bc-files').inputValue(),'rules.h');
  assert.equal(((await at('.bc-source pre').textContent()).split('={')[1].match(/-?\d+/g)).length,48);
  await shot('weights');
  await at('[data-bc-view=trace]').click();
  for(const [k,n] of [[51,2],[62,3],[73,4]]){
    await at('.bc-jump').click();await wait(k,113,n);
  }
  await at('.bc-end').click();await wait(103,12,4);
  assert(await at('.step').isDisabled());
  assert.deepEqual(await at('.bc-card output').allTextContents(),['7.893 s','10.119 s','12.340 s','14.526 s']);
  await shot('finish');
  await at('.bc-card').first().click();await wait(40,113,1);
  await at('.bc-prev').click();await wait(39,null,0);
  await at('.bc-next').click();await wait(40,null,1);
  for(const [mode,n] of [['grayscale',0],['red_blue_swap',0],['down_16px',0],['down_8px',4],['exposure_70pct',4],['blur_x_11px',4],['original',4]]){
    const k=await shell.getAttribute('data-frame');
    await at('.bc-camera').selectOption(mode);
    assert.equal(await shell.getAttribute('data-frame'),k);
    await slide(103);await wait(103,null,n);
    console.log('condition',mode,n);
  }
  await page.locator('.bc-note .check-toggle').click();
  const checks=page.locator('#run-checks');
  assert(await checks.isVisible());
  assert.match(await checks.locator('a').first().getAttribute('href'),/tools\/bottle-line-counter\/README.md$/);
  await page.locator('.bc-note .check-toggle').click();
  await at('.toggle').click();
  await page.waitForFunction(()=>Number(document.querySelector('.bottle-counter')?.dataset.frame)<12);
  await at('.reset').click();await wait(0,119,0);
  await at('.speed select').selectOption('2');
  await shell.evaluate(el=>{
    window.crossings=[];
    new MutationObserver(()=>{
      if(el.dataset.line==='113')window.crossings.push([Number(el.dataset.frame),Number(el.querySelector('.bc-count').textContent)]);
    }).observe(el,{attributes:true,attributeFilter:['data-op']});
  });
  await at('.toggle').click();
  await page.waitForFunction(()=>document.querySelector('.bottle-counter .runstate').textContent==='Complete',null,{timeout:26000});
  assert.deepEqual(await page.evaluate(()=>window.crossings),[[40,1],[51,2],[62,3],[73,4]]);
  console.log('Autoplay completed, all four increments visited in order');
  await load('zh');
  await slide(51);await wait(51,null,2);
  await sizes('zh');
  await at('.enlarge').click();assert(await shell.evaluate(el=>el.classList.contains('expanded')));
  await page.keyboard.press('Escape');assert(!(await shell.evaluate(el=>el.classList.contains('expanded'))));
  await page.goto(base+'/?lang=zh&bottleFrame=41&bottleOp=cross&bottleSamples=1#bottle-line-counter');
  await wait(40,113,1);
  assert.equal(await at('.bc-taps').getAttribute('aria-pressed'),'true');
  await at('.step').click();
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('bottleOp')!=='cross');
  const selected=await shell.getAttribute('data-op');
  await page.reload();
  await wait(40,null,1);
  assert.equal(await shell.getAttribute('data-op'),selected);
  await page.goto(base+'/?bottleMode=grayscale&bottleFrame=104#bottle-line-counter');
  await wait(103,null,0);
  assert.equal(await at('.bc-camera').inputValue(),'grayscale');
  await at('.image-picker').selectOption('cifar100');
  await page.waitForFunction(()=>location.hash==='#cifar100'&&!location.search.includes('bottle'));
  assert.deepEqual(errors,[]);
  console.log('UI passed',version);
});
