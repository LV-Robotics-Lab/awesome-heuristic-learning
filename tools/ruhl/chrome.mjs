import {launch,base,arg} from './tools.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const verified=JSON.parse(readFileSync(new URL('./checks.json',import.meta.url)));
const pins=JSON.parse(readFileSync(new URL('../../docs/lab/ruhl/pins.json',import.meta.url)));
const out=arg('--screens'),errors=[],browser=await launch();
const results={chrome:browser.version(),rendered:0,checked:0,layouts:[],views:[],jumps:0};
const sha=buf=>createHash('sha256').update(buf).digest('hex');
try{
  const page=await browser.newPage({viewport:{width:1360,height:1000},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const bench=page.locator('.bench.ruhl'),el=s=>bench.locator(s),click=s=>el(s).click();
  const data=()=>bench.evaluate(x=>({...x.dataset}));
  const wait=async s=>{
    await page.waitForSelector('.ruhl'+s+', .ruhl .rv-wait small',{timeout:40000});
    if(await el('.rv-wait small').count())throw Error(await el('.rv-wait').innerText());
  };
  const tab=i=>click('[data-tab="'+i+'"]');
  const capture=async name=>{if(out)await bench.screenshot({path:out+'/'+name+'.png'})};
  const shot=async()=>sha(await el('.rh-world').screenshot());
  const sync=async()=>{
    const d=await data();
    assert.equal(await el('.rv-row.on').getAttribute('data-pos'),d.rhLine);
    assert.equal(await el('.rv-row.on').getAttribute('data-source'),d.rhSource);
    assert.equal(await el('.rv-location').textContent(),'L'+d.rhLine);
    assert.equal(await el('.exec-no').textContent(),'#'+(+d.cursor+1));
    if(d.rhPane==='0'){
      assert.equal(await el('.rh-world').getAttribute('data-idx'),d.cursor);
      assert.equal(await el('.rh-inset canvas').getAttribute('data-sha'),d.rhInput);
    }
    assert.equal(d.rhTcp.split(',').length,3);
    assert.equal(d.rhQ.split(',').length,6);
    return d;
  };
  async function verifyRGB(){
    const signatures=await el('.rh-image').evaluate(async canvas=>{
      const bytes=canvas.getContext('2d').getImageData(0,0,640,480).data;
      const rgb=new Uint8Array(640*480*3);
      for(let i=0,k=0;i<bytes.length;i+=4){
        rgb[k++]=bytes[i];rgb[k++]=bytes[i+1];rgb[k++]=bytes[i+2];
      }
      return [canvas.dataset.sha,[...new Uint8Array(await crypto.subtle.digest('SHA-256',rgb))].map(x=>x.toString(16).padStart(2,'0')).join('')];
    });
    assert.equal(signatures[0],signatures[1]);return signatures[0];
  }
  async function layout(lang){
    for(const width of [320,390,720,840,1110,1360]){
      await page.setViewportSize({width,height:970});
      for(let i=0;i<4;i++){
        await tab(i);
        const mismatch=await bench.evaluate(x=>{
          const bad=[];
          for(const s of ['.rh-wrap','.rh-tabs','.rh-scene','.rh-bar','.rh-foot','.rh-detail','.rh-pickers','.rh-camera','.rh-joints',
            '.rh-pixel','.rh-about','.stage-head','.editor-head','.tools','.measure']){
            const e=x.querySelector(s);
            if(e.clientWidth&&e.scrollWidth>e.clientWidth+1)bad.push({s,width:e.scrollWidth,canvas:e.clientWidth});
          }
          const a=x.querySelector('.rh-inset').getBoundingClientRect(),b=x.querySelector('.rh-views').getBoundingClientRect();
          if(a.width&&b.width&&a.right>b.left)bad.push({inset:a.right,views:b.left});
          const c=x.querySelector('.rh-image');
          if(c.clientWidth&&Math.abs(c.clientWidth-c.clientHeight*4/3)>2)bad.push({aspect:c.clientWidth,h:c.clientHeight});
          return bad;
        });
        if(mismatch.length)errors.push({lang,width,i,mismatch});
        if(width===320||width===1360&&i===0)await capture(lang+width+'-'+i);
      }
      results.layouts.push(lang+width);
    }
    await tab(0);
  }
  await page.goto(new URL('#ruhl',base).href);
  await wait('[data-ready=true][data-cursor="-1"]');
  assert.equal(await el('.table-source').inputValue(),'ruhl');
  assert.equal((await data()).rhLive,'true');
  assert.equal((await data()).rh3d,'true');
  for(const [i,name]of ['setup','rail','items','decision'].entries()){
    await click('.step');await wait('[data-cursor="'+i+'"]');
    assert.equal((await sync()).rhKind,name);
  }
  await click('.toggle');await wait('[data-rh-tick="8"]');await click('.toggle');
  const pause=await sync();await page.waitForTimeout(230);assert.equal((await data()).cursor,pause.cursor);
  await click('.reset');await wait('[data-cursor="-1"]');
  for(const [index,item]of verified.cases.entries()){
    const {kind,direction}=item;
    if(await el('.rh-kind').inputValue()!==kind)await el('.rh-kind').selectOption(kind);
    if(await el('.rh-travel').inputValue()!==String(direction))await el('.rh-travel').selectOption(String(direction));
    await wait('[data-cursor="-1"]');await click('.rv-end');await wait('[data-done=true]');
    const end=await sync();
    assert.equal(end.rhKind,'done');assert.equal(+end.cursor+1,item.stops);
    assert.equal(+end.rhCommands,item.commands);assert.equal(+end.rhTick,item.agentFrames);
    await tab(2);
    // Revisit every source stop. The slider uses the same path as a user
    // selecting an entry in Calls. No new inference happens during review.
    const reviewed=await bench.evaluate(box=>{
      const sel=s=>box.querySelector(s),seek=sel('.rv-seek');
      let previous,commands=0,motion=0;
      for(let i=0;i<=Number(seek.max);i++){
        seek.value=i;seek.dispatchEvent(new Event('input',{bubbles:true}));
        const d=box.dataset,current=sel('.rv-row.on')?.dataset;
        if(+d.cursor!==i||current?.pos!==d.rhLine||current?.source!==d.rhSource)throw Error('Source mismatch at '+i);
        const tcp=d.rhTcp.split(',').map(Number);
        const q=d.rhQ.split(',').map(Number);
        for(let j=0;j<6;j++){
          const value=sel('.rh-joints tbody tr:nth-child('+(j+1)+') td:nth-child(2)').title;
          if(q[j]!==Number(value))throw Error('Q mismatch '+i);
        }
        const label=tcp.map(x=>(x*1000).toFixed(1)).join(' · ');
        if(!sel('.rh-foot output').textContent.startsWith(label))throw Error('TCP mismatch '+i);
        if(d.rhKind==='command')commands++;
        if(previous&&previous!==d.rhQ){
          if(!['command','preset'].includes(d.rhKind))throw Error('Pose changed during '+d.rhKind);
          motion++;
        }
        previous=d.rhQ;
        if(commands!==+d.rhCommands)throw Error('Command count '+i);
      }
      return {steps:+seek.max+1,commands,motion};
    });
    assert.equal(reviewed.steps,item.stops);assert.equal(reviewed.commands,item.commands);
    assert.equal(reviewed.motion>0,kind!=='contrast');
    results.checked+=item.stops;results.rendered++;
    await tab(0);
    console.log(kind,direction,reviewed);
    if(index===0){
      await capture('end');
      const endPixels=await shot();
      await el('.rh-jump').selectOption({label:'Matched'});assert.equal((await sync()).rhKind,'match');
      const matchPixels=await shot();assert.notEqual(endPixels,matchPixels);
      await capture('match');await click('.rh-inset');await el('.rh-boxes').uncheck();
      for(const lens of ['head','left','right']){
        await click('[data-camera="'+lens+'"]');const digest=await verifyRGB();
        if(lens==='head')assert.equal(digest,(await data()).rhInput);
        results.views.push({lens,sha:digest});
      }
      await tab(0);await el('.rh-jump').selectOption({label:'Contact check'});
      const close=await sync();assert.equal(close.rhKind,'check');
      await click('[data-view=near]');const near=await shot();await capture('near');
      await click('[data-view=top]');assert.notEqual(near,await shot());await click('[data-view=full]');
      await click('.exec-button');assert.equal(await el('.exec-list li').count(),+close.cursor+1);
      await el('.exec-list li button').nth(1).click();assert.equal((await sync()).rhKind,'rail');
      if(await el('.exec-list').isVisible())await click('.exec-button');
      await click('[data-version=guide]');assert.match(await el('.rv-guide .rv-hot h4').innerText(),/^L1838/);
      await click('[data-version=raw]');assert.equal(await el('.rv-srcrow.rv-hot i').innerText(),'1838');
      for(const name of ['dynamic_mem.py','arm.py','motion.py','test_r36_conveyor.py','test_w5_dynmem.py']){
        await el('.rv-rawbar select').selectOption(name);
        const data=await el('.rv-srcrow code').evaluateAll(ns=>ns.map(n=>n.textContent===' '?'':n.textContent).join('\n'));
        assert.equal(sha(data),pins.files[name].sha256);
      }
      await click('[data-version=trace]');
      for(const title of await el('.rh-jump option').allTextContents().then(a=>a.slice(1))){
        await el('.rh-jump').selectOption({label:title});await sync();results.jumps++;
      }
      await layout('en');
    }
  }
  assert.equal(results.checked,verified.stops);
  await page.goto(new URL('?lang=zh&belt=clear&travel=left#ruhl',base).href);
  await wait('[data-ready=true][data-cursor="-1"]');
  assert.equal(await el('.rh-kind').inputValue(),'clear');assert.equal(await el('.rh-travel').inputValue(),'-1');
  await click('.rv-end');await wait('[data-done=true]');
  await el('.rh-jump').selectOption({label:'核对接触点'});assert.equal((await sync()).rhKind,'check');
  await layout('zh');
  await el('.table-source').selectOption('word-switch');
  await page.waitForSelector('.bench.word-switch');
  assert.ok(!new URL(page.url()).searchParams.has('belt')&&!new URL(page.url()).searchParams.has('travel'));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(results,null,2));
}finally{await browser.close()}
