// Browser integration test. Use the regular player, not its direct task API.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4198/';
const chrome=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const page=await chrome.newPage({reducedMotion:'reduce',viewport:{width:1440,height:940}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  const Worker=globalThis.Worker;
  window.Worker=class extends Worker{
    constructor(...params){
      super(...params);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.gainError=s.error;
        if(!s.gain)return;
        window.received=(window.received||0)+1;
        window.current=s;
        if(s.reset)window.image=null;
        if(s.gain.shot)window.image=s.gain.shot;
      });
    }
  };
});
const node=sel=>page.locator(sel);
async function ready(){
  await page.waitForFunction(()=>window.gainError||document.querySelector('.gain .step:enabled')&&window.current?.start);
  assert.equal(await page.evaluate(()=>window.gainError),undefined);
}
async function action(sel,extra=''){
  const previous=await page.evaluate(()=>window.received);
  if(extra)await node(sel).selectOption(extra);
  else await node(sel).click();
  await page.waitForFunction(prev=>window.gainError||window.received>prev,previous);
  assert.equal(await page.evaluate(()=>window.gainError),undefined);
}
async function step(op){
  await action('.step');
  const state=await page.evaluate(()=>{
    const s=window.current;
    return {op:s.gain.op,at:s.gain.line,done:s.done,result:s.gain.result,
      query:s.trace.ops.at(-1).calls?.map(c=>c.path),time:s.time,
      status:document.querySelector('.watch output').textContent};
  });
  assert.equal(state.op,op);
  assert.equal(state.done,false);
  assert.equal(state.result,null);
  return state;
}
async function source(line,file){
  assert.equal(await node('[data-version="raw"]').getAttribute('aria-pressed'),'true');
  assert.equal(await node('.watch output').textContent(),file.split('/').at(-1)+' · L'+line);
  assert.ok(await page.evaluate(({line,file})=>{
    const text=document.querySelector('.compact').firstChild.data;
    const row=text.split('# '+file+'\n')[1].split('\n')[line-1];
    return row.trim().length&&Array.from(CSS.highlights.get('piper-current'))[0].toString()===row;
  },{line,file}));
}
async function compare(){
  const button=node('.gain-sensor');
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'),'true');
  assert.ok(await page.evaluate(()=>{
    const {before,rgb}=window.image;
    const originals=[before,rgb];
    const gains=window.current.gain.gains;
    const lut=new Uint8ClampedArray(768);
    for(let i=0;i<768;i++)lut[i]=gains[i%3]*Math.floor(i/3);
    const card=document.querySelector('.gain-sensor');
    const canvases=[...card.querySelectorAll('canvas')];
    if(canvases.length!==2||card.scrollWidth>card.clientWidth+1)return false;
    let different=false;
    for(let i=0;i<rgb.length;i++){
      if(rgb[i]!==lut[before[i]*3+i%3])return false;
      different||=rgb[i]!==before[i];
    }
    if(different!==gains.some(x=>x!==1))return false;
    for(const [id,canvas] of canvases.entries()){
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      for(let i=0,j=0;i<originals[id].length;i+=3,j+=4)
        for(let c=0;c<3;c++)if(data[j+c]!==originals[id][i+c])return false;
    }
    return true;
  }));
  for(const width of [1440,1150,1024,850,720,530,390,360,320]){
    await page.setViewportSize({width,height:940});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const metrics=await page.evaluate(()=>{
      const viewport=document.querySelector('.viewport').getBoundingClientRect();
      const card=document.querySelector('.gain-sensor').getBoundingClientRect();
      const valid=card.left>=viewport.left-1&&card.right<=viewport.right+1&&
        card.top>=viewport.top-1&&card.bottom<=viewport.bottom+1;
      const row=document.querySelector('.stage-head');
      return [document.documentElement.scrollWidth<=innerWidth+1,row.scrollWidth<=row.clientWidth+1,valid];
    });
    assert.deepEqual(metrics,[true,true,true],'width '+width+' · '+metrics.join(','));
    if(process.env.SCREENS&&[320,1440].includes(width))await page.screenshot({
      path:resolve(process.env.SCREENS,'gain-'+width+'.png')});
  }
  await page.setViewportSize({width:1440,height:940});
  await button.press('Escape');
  assert.equal(await button.getAttribute('aria-expanded'),'false');
}
async function evidence(){
  await node('.check-toggle').click();
  const panel=node('#run-checks');
  await panel.waitFor();
  const copy=await panel.innerText();
  for(const n of [287,286,492])assert.ok(copy.includes(String(n)));
  const links=await panel.locator('a').evaluateAll(list=>list.map(a=>a.href));
  for(const file of ['README.md','checks.json'])assert.ok(links.some(x=>x.endsWith('/tools/gain/'+file)));
  await node('.check-toggle').press('Escape');
  await panel.waitFor({state:'hidden'});
}
async function finish(pass,steps){
  await action('.pool-finish');
  const result=await page.evaluate(()=>window.current.gain.result);
  assert.equal(result.passed,pass);
  assert.equal(result.steps,steps);
  assert.ok(await page.evaluate(()=>window.current.done));
}

try{
  await page.goto(base+'#jepa-hl',{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await node('.table-layout').inputValue(),'2');
  assert.equal(await node('.table-revision').inputValue(),'final');
  assert.equal(await node('.table-source').inputValue(),'jepa-hl');
  assert.ok(await node('.gain-sensor').isHidden());
  assert.ok(await page.evaluate(()=>!window.current.gain.result&&!window.image&&window.current.line===-1));
  await evidence();
  const first=await step('target');
  assert.ok(first.query.some(p=>p.endsWith('J › camera › render')));
  assert.ok(first.query.some(p=>p.endsWith('J › G')));
  assert.ok(first.query.some(p=>p.endsWith('J › M')));
  const before=await page.evaluate(()=>Array.from(window.current.pos));
  await compare();
  assert.deepEqual(await page.evaluate(()=>Array.from(window.current.pos)),before);
  await node('.exec-button').click();
  assert.match(await node('#exec-calls').innerText(),/camera/);
  await node('.exec-button').click();
  await node('[data-version="raw"]').click();
  await source(11,'heldout/policy.py');
  for(const [op,line] of [['limit',32],['set',35],['physics',36]]){
    const state=await step(op);
    await source(line,'arena.py');
    assert.equal(state.at,-line);
    assert.equal(state.time===first.time,op!=='physics');
    const moved=await page.evaluate(old=>old.some((x,i)=>x!==window.current.pos[i]),before);
    assert.equal(moved,op==='physics');
  }
  await node('[data-version="guide"]').click();
  assert.match(await node('.guide-text').innerText(),/RGB|gain/);
  await node('[data-version="trace"]').click();
  await action('.kori-jump');
  assert.ok(await page.evaluate(()=>{
    const s=window.current;
    return s.checkpoint&&!s.gain.result&&s.gain.step===s.gain.at-8&&s.gain.jump===null;
  }));
  await finish(true,510);
  await action('.toggle'); // Loop the finished trial and run to a new wrist observation.
  await page.waitForFunction(()=>window.image?.serial>1&&!window.current.gain.result);
  await node('.toggle').click();
  await page.waitForFunction(()=>document.querySelector('.runstate').innerText.includes('Paused'));
  await page.waitForTimeout(150);
  const paused=await page.evaluate(()=>[window.received,window.current.time,window.image.name]);
  assert.match(paused[2],/wrist/);
  await page.waitForTimeout(280);
  assert.deepEqual(await page.evaluate(()=>[window.received,window.current.time,window.image.name]),paused);
  await action('.reset');
  assert.ok(await page.evaluate(()=>!window.current.gain.result&&!window.current.done&&!window.image));
  assert.ok(await node('.gain-sensor').isHidden());
  await action('.table-revision','seed');
  await ready();
  assert.match(await node('.original-link').getAttribute('href'),/\/seed\.py$/);
  assert.equal(await node('.table-layout').inputValue(),'2');
  await finish(false,477);
  await action('.table-shift','unit');
  await ready();
  assert.deepEqual(await page.evaluate(()=>window.current.gain.gains),[1,1,1]);
  await step('target');
  await compare();
  await finish(true,510);
  await page.goto(base+'?lang=zh&task=push&layout=2&revision=w#jepa-hl',{waitUntil:'domcontentloaded'});
  await ready();
  await evidence();
  assert.match(await node('.program-size').innerText(),/4,913/);
  await step('target');
  await node('[data-version="raw"]').click();
  await source(11,'round1/winner.py');
  assert.match(await node('.blurb').innerText(),/增益/);
  await page.goto(base+'?task=pen&revision=seed&layout=5#jepa-hl',{waitUntil:'domcontentloaded'});
  await ready();
  const placed=await page.evaluate(()=>Array.from(window.current.pos));
  await finish(false,0);
  assert.match(await page.evaluate(()=>window.current.gain.result.error),/zero-size/);
  assert.deepEqual(await page.evaluate(()=>Array.from(window.current.pos)),placed);
  assert.ok(await node('.gain-sensor').isVisible());
  assert.equal(await node('.piper-push').innerText(),'Empty mask');
  for(const [task,count,h] of [['pen',520,480],['jepa',468,480],['cube',184,720],['airpods',297,720]]){
    await page.goto(base+'?task='+task+'&layout=1#jepa-hl',{waitUntil:'domcontentloaded'});
    await ready();
    await step('target');
    assert.equal(await page.evaluate(()=>window.image.rgb.length),h*h*4);
    if(process.env.SCREENS)await node('.viewport').screenshot({path:resolve(process.env.SCREENS,'gain-'+task+'.png')});
    await finish(true,count);
    const ask=await page.evaluate(()=>window.current.gain.result.shots);
    assert.equal(ask[0][1],'head');
    assert.equal(ask.length>1,task==='jepa');
  }
  assert.deepEqual(errors,[]);
  console.log('Verified all five tasks, four RGB canvases, loop, pause and step, source highlights, reset, checkpoint, pass, miss and a camera error, unit gain, Chinese and nine viewport widths.');
}finally{await chrome.close()}
