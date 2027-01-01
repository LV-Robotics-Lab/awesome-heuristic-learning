/** Exercise the registered bilingual gallery, including the live worker and source fallback. */
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {writeFileSync,readFileSync} from 'node:fs';
import {launch} from './serve.mjs';

const [v1,v2,out]=process.argv.slice(2);
if(!v2)throw Error('Usage: node ui.mjs <initial> <final> [report.json]');
const bad=!!process.env.NV_BAD,remote=!!process.env.NV_REMOTE;
assert(!(bad&&remote),'Use one source test at a time');
const images=process.env.NV_SCREEN;
function sha(buf){return createHash('sha256').update(buf).digest('hex')}
const hashes=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../docs/lab/novak101/pins.json'),'utf8'));

await launch(v1,v2,async(page,origin,chrome)=>{
  const report={chrome,sources:bad?'picker':remote?'public':'local',cases:[],sizes:{},external:[]};
  const bench=page.locator('.bench.novak101');
  const query=s=>bench.locator(s);
  const click=s=>query(s).click();
  const pick=(s,v)=>query(s).selectOption(v);
  const state=()=>bench.evaluate(e=>({...e.dataset}));
  const shot=async name=>{if(images)await bench.screenshot({path:resolve(images,name+'.png'),animations:'disabled'})};
  const snapshot=async()=>sha(await query('.nv-view').screenshot({animations:'disabled'}));
  page.on('response',r=>{
    if(!r.url().startsWith(origin)&&r.url().startsWith('https:')&&r.ok())report.external.push(r.url());
  });
  page.on('console',m=>{if(m.type()==='error'&&m.text().indexOf('Failed to load resource')<0)console.error(m.text().slice(0,325))});
  const wait=async(want,fn=null)=>{
    try{
      await page.waitForFunction(w=>{
        const b=document.querySelector('.bench.novak101');
        return b&&(b.querySelector('.rv-wait small')||Object.entries(w).every(([k,v])=>b.dataset[k]===String(v)));
      },want);
      if(await query('.rv-wait small').count())throw Error(await query('.rv-wait').innerText());
      if(fn)await fn();
      const d=await state();
      const row=await query('.rv-row.on').evaluate(e=>({...e.dataset,value:e.querySelector('output')?.textContent}));
      assert.equal(row.source,d.nvSource);
      assert.equal(row.pos,d.nvLine);
      assert.equal(row.value,await query('.watch output').textContent());
      assert.equal(d.nvQ.split(',').length,13);assert.equal(d.nvControl.split(',').length,6);
      return d;
    }catch(error){
      console.error('Expected',want,'got',await state());
      await shot('failure');
      throw error;
    }
  };
  async function size(label,width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const measured=await bench.evaluate(b=>{
      const bounds=b.getBoundingClientRect(),list=b.querySelectorAll(
        '.nv-nav,.nv-state,.nv-values,.nv-tip,.stage-head,.nv-config,.nv-refs,.nv-lens,.nv-rules,.nv-tests,.nv-axes,.nv-pixel,.nv-cam');
      const overflow=[];
      for(const el of list){
        if(!el.clientWidth)continue;
        if(el.scrollWidth>el.clientWidth+2)overflow.push([el.className,el.scrollWidth,el.clientWidth]);
      }
      return {width:bounds.width,height:bounds.height,viewport:innerWidth,overflow};
    });
    assert(measured.width<=width);
    assert.deepEqual(measured.overflow,[]);
    report.sizes[label]=measured;
    await shot(label);
  }
  const jump=phase=>pick('.nv-jump',phase);
  const tab=name=>click('[data-nv-tab="'+name+'"]');
  const input=name=>click('[data-nv-input="'+name+'"]');
  const mode=name=>click('[data-version="'+name+'"]');
  const readSource=async(path,line)=>{
    await mode('raw');
    assert.equal(await query('.rv-raw select').inputValue(),path);
    const [version,file]=path.split('/');
    assert.equal(await query('.rv-srcrow.rv-hot i').textContent(),String(line));
    const full=await query('.rv-srcrow code').evaluateAll(rows=>rows.map(el=>el.textContent===' '?'':el.textContent).join('\n'));
    assert.equal(sha(full),hashes[version].files[file]);
    assert((await query('.rv-raw a').getAttribute('href')).endsWith('/'+hashes[version].revision+'/'+file+'#L'+line));
    await mode('guide');
    assert.match(await query('.rv-guide .rv-hot h4').textContent(),new RegExp('^L'+line+' '));
    await mode('trace');
  };
  const mark=async (label,criteria)=>{
    const d=await wait(criteria);
    const {nvLayout,nvGeometry,nvProgram,nvBits,nvTime,nvHeight,nvPeak,nvTick,nvLine,nvVerdict}=d;
    report.cases.push({label,nvLayout,nvGeometry,nvProgram,nvBits,nvTime,nvHeight,nvPeak,nvTick,nvLine,nvVerdict});
    await shot(label);
    console.log(label,nvTick,nvTime,nvLine);
    return d;
  };
  await page.goto(origin+'/?lang=en#novak101');
  if(bad){
    await query('.nv-local').waitFor({state:'visible'});
    const input=query('.rv-wait input[type=file]').first();
    await input.setInputFiles({name:'policy.py',mimeType:'text/plain',buffer:Buffer.from('wrong digest')});
    await page.waitForFunction(()=>document.querySelector('.nv-local')!=null);
    assert.equal(await query('.rv-wait input[type=file]').count(),2);
    await input.setInputFiles([resolve(v1,'policy.py'),resolve(v2,'policy.py')]);
  }
  const first=await wait({ready:true,nvKind:'setup',cursor:0,nvLayout:300,nvLine:43,nvWebgl:true});
  assert.equal(first.nvLive,'true');
  assert.equal(await query('.table-source').inputValue(),'novak101');
  assert.equal(await query('.nv-seed option').count(),45);
  assert.equal(await query('.nv-refs button').count(),0);
  if(remote)assert.equal(new Set(report.external).size,9);
  await size('overview',1420,1000);
  await readSource('v2/sim_env.py',43);
  await tab('rgb');
  await click('.step');
  await mark('pictures',{nvKind:'images',nvLine:50,cursor:1});
  await input('front');
  assert.match(await query('.nv-frame').textContent(),/σ/);
  await click('.step');
  await wait({nvKind:'mask',nvLine:26,cursor:2});
  await input('mask');
  await readSource('v2/policy.py',26);
  await query('.nv-photo canvas').click();
  assert.match(await query('.nv-pixel output').textContent(),/M [01]/);
  await click('.step');await wait({nvLine:27,cursor:3});
  await click('.step');await mark('morphology',{nvLine:29,cursor:4});
  await click('.nv-lines');
  await pick('.speed select','0.5');
  await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.bench.novak101').dataset.cursor>4);
  await click('.toggle');
  const before=await state();
  await page.waitForTimeout(600);
  assert.deepEqual(await state(),before);
  await click('.nv-lines');
  await pick('.speed select','1');
  const maskHash=await query('.nv-pixel').getAttribute('title');
  assert.equal(maskHash.length,64);
  await jump('grip');
  const grip=await mark('inner',{nvStage:'grip',nvKind:'peak',nvTick:368,nvBits:3});
  assert.equal(grip.nvLine,'74');
  await click('.nv-proxy');
  assert.equal(new URL(page.url()).searchParams.get('draw'),'boxes');
  const partHash=await snapshot();
  const side=await query('.nv-inset canvas').evaluate(c=>c.toDataURL());
  await click('.nv-inset');
  assert.match(await query('.nv-inset span').textContent(),/X–Y/);
  assert.notEqual(await query('.nv-inset canvas').evaluate(c=>c.toDataURL()),side);
  await shot('top-projection');
  await click('.nv-inset');
  assert.equal(await query('.nv-inset canvas').evaluate(c=>c.toDataURL()),side);
  await click('.exec-button');
  const calls=query('.exec-list li');
  assert.equal(await calls.count(),3);
  assert.match(await calls.nth(1).textContent(),/episode › mj_step/);
  await calls.first().locator('button').click();
  const pre=await wait({nvKind:'command',nvTick:367,nvCycle:368,nvLine:72});
  await click('.step');
  const post=await wait({nvKind:'step',nvTick:368,nvCycle:368,nvLine:73});
  assert.equal(pre.nvControl,post.nvControl);assert.notEqual(pre.nvQ,post.nvQ);
  assert(Math.abs(+post.nvTime-pre.nvTime-.02)<1e-10);
  assert.equal(post.nvQ,grip.nvQ);assert.equal(post.nvBits,grip.nvBits);
  await click('.rv-prev');
  assert.deepEqual(await state(),pre);
  await click('.step');await wait({nvKind:'step',nvLine:73});await click('.step');
  await wait({nvKind:'peak',nvLine:74});
  assert.equal(await snapshot(),partHash);
  const navigate=async pos=>query('.rv-seek').evaluate((el,i)=>{
    el.value=i;el.dispatchEvent(new Event('input',{bubbles:true}));
  },pos);
  await navigate(1);await wait({nvKind:'images',cursor:1,nvTick:0});
  await navigate(grip.cursor);
  await wait({nvTick:368,nvKind:'peak',cursor:grip.cursor});
  assert.equal(await snapshot(),partHash);
  await jump('raised');
  const lifted=await mark('raised',{nvStage:'transfer',nvTick:453,nvKind:'peak'});
  assert(+lifted.nvHeight>29);
  assert.notEqual(await snapshot(),partHash);
  if(!remote&&!bad){
    await jump('grip');
    await wait({nvStage:'grip',nvTick:368,nvKind:'peak'});
    await click('.nv-compare');
    await mark('block',{nvStage:'grip',nvTick:362,nvGeometry:'v1',nvProgram:'v1',nvBits:3,nvKind:'peak'});
    await click('.nv-compare');
    await mark('gap',{nvStage:'grip',nvTick:362,nvGeometry:'v2',nvProgram:'v1',nvBits:0,nvKind:'peak'});
    await tab('rgb');
    assert.equal(await query('.nv-pixel').getAttribute('title'),maskHash);
    await input('top');await shot('part-xy');
    await jump('raised');
    const missed=await mark('miss',{nvStage:'transfer',nvTick:473,nvKind:'peak'});
    assert(+missed.nvPeak<.001);
    await click('.rv-end');
    await mark('failed',{done:true,nvVerdict:false,nvLine:109});
    await tab('tests');
    assert.equal(await query('.nv-refs button').count(),4);
    await size('narrow-score',360,828);
    await query('.nv-refs button').last().click();
    const passed=await mark('placed',{done:true,nvVerdict:true,nvProgram:'v2',nvGeometry:'v2'});
    assert.equal(Number(passed.nvPeak).toFixed(2),'50.68');
    await tab('axes');await size('narrow-axes',375,791);
    assert.equal(await query('.nv-axes tbody tr').count(),6);
    await tab('arm');await size('narrow-arm',390,840);
    await pick('.nv-seed','302r');
    await wait({nvProgram:'v2',nvLayout:'302r',done:true,nvVerdict:true});
    await pick('.nv-program','v1');
    const low=await mark('low-lift',{nvLayout:'302r',nvProgram:'v1',done:true,nvVerdict:false});
    assert.equal(Number(low.nvPeak).toFixed(2),'33.08');assert.equal(+low.nvBits&4,4);
    await tab('tests');
    const verdicts=await query('.nv-rules output').evaluateAll(nodes=>nodes.map(e=>e.dataset.result));
    assert.deepEqual(verdicts,['fail','pass','pass','pass','pass']);
    await page.goto(origin+'/?lang=zh&pose=flipped&seed=302&cue=vision#novak101');
    await mark('reverse',{nvKind:'estimate',nvLayout:'302r',nvProgram:'v2',nvLine:52});
    assert.equal(await query('.nv-compare').textContent(),'对比初版');
    assert(await query('.nv-rgb').isVisible());
    await click('.exec-button');
    const flip=query('.exec-list li').filter({hasText:'L57'});
    assert.equal(await flip.count(),1);
    await flip.locator('button').click();
    await wait({nvKind:'flip',nvLine:57,nvSource:'v2/policy.py'});
    await readSource('v2/policy.py',57);
    await size('narrow-vision',360,828);
    await jump('grip');await wait({nvKind:'peak',nvStage:'grip'});
    await click('.nv-inset');
    await size('narrow-contact',375,812);
    await click('.reset');
    await wait({cursor:0,nvTick:0,nvKind:'setup',nvLayout:'302r'});
    await pick('.table-source','so101');
    await page.waitForURL(/#so101$/);
    assert.equal(await bench.count(),0);
  }
  if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log('OK',report.chrome,report.sources,report.cases.length);
});
