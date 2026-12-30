// HP_BROWSER=chrome node tools/imagenet/gallery.mjs v2-head.tar [base URL]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const [archive,base='http://127.0.0.1:4214/']=process.argv.slice(2);
const data=await readFile(archive);
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(data),'bf7781ccf2a9086a18d4d7153ab7e3e645e28f54fee8fe875e37a9289e2eedcd');
const csv=async path=>(await readFile(new URL(path,import.meta.url),'utf8'))
  .trim().split('\n').slice(1).map(s=>s.split(','));
const native=await csv('native.csv'),out=await csv('browser.csv');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(process.env.JPEG_FIXTURES){
    await page.route('https://huggingface.co/datasets/vaishaal/ImageNetV2/**',async r=>{
      const request=r.request();
      if(request.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'range'}});
      const [,a,b]=request.headers().range.match(/bytes=(\d+)-(\d+)/);
      assert(+b<data.length);
      return r.fulfill({status:206,body:data.subarray(+a,+b+1),headers:{
        'access-control-allow-origin':'*','content-range':'bytes '+a+'-'+b+'/*'
      }});
    });
  }
  if(process.env.WEIGHTS){
    await page.route('https://media.githubusercontent.com/**/imagenet/6.3/model/data.pt',r=>
      r.fulfill({path:process.env.WEIGHTS,headers:{'access-control-allow-origin':'*'}}));
  }
  const frame=page.locator('.bench.imnet'),q=s=>frame.locator(s);
  const until=async(sel,text,timeout=55000)=>{
    await page.waitForFunction(([s,t])=>{
      const a=document.querySelector('.imnet .runstate')?.textContent;
      return document.querySelector('.imnet '+s)?.textContent===t||['Unavailable','未就绪'].includes(a);
    },[sel,text],{timeout});
    assert.equal(await q(sel).textContent(),text,await q('.im-progress').getAttribute('title')||sel);
  };
  const run=async zh=>{
    await q('.speed select').selectOption('fast');
    await q('.toggle').click();
    await until('.runstate',zh?'已完成':'Finished',300000);
  };
  const ranks=async key=>{
    await q('.im-ranks select').selectOption(key);
    return q('.im-ranks li').evaluateAll(items=>items.map(el=>el.title.match(/#(\d+)/)[1]).join(' '));
  };
  const widths=[1440,1024,912,821,820,600,414,375,320];
  async function fit(){
    for(const width of widths){
      await page.setViewportSize({width,height:844});
      const bad=await frame.evaluate(el=>{
        const errors=[];
        if(document.documentElement.scrollWidth>innerWidth+1)errors.push('body');
        for(const node of el.querySelectorAll('.stage-head,.editor-head,.im-space,.im-grid,.im-info,.im-layers,.measure,.im-line,.im-select,.im-conclusion,.listing,.tools')){
          if(node.clientWidth&&node.scrollWidth>node.clientWidth+2)errors.push(node.className);
        }
        const c=el.querySelector('canvas');
        if(c.clientWidth<110||c.clientHeight<120||getComputedStyle(c).objectFit!=='contain')errors.push('photo');
        return errors;
      });
      assert.deepEqual(bad,[],String(width)+' '+bad.join(', '));
    }
  }
  await page.goto(new URL('#imagenet',base).href,{waitUntil:'domcontentloaded'});
  await until('.runstate','Ready');
  assert.ok(await q('.im-truth').isHidden());
  assert.ok(await q('.im-ranks').isHidden());
  assert.equal(await q('.im-ranks select').inputValue(),'here');
  assert.equal(await q('.im-group').inputValue(),'showcase');
  assert.equal(await q('.im-nav span').textContent(),'1 / 10');
  assert.match(await page.locator('.im-selection-stats').textContent(),/Curated demonstration \(not a benchmark\).*Top.1 8\/10.*Top.5 9\/10/);
  assert.equal(new URL(page.url()).searchParams.get('gallery'),'showcase');
  assert.deepEqual(await q('.image-picker option').evaluateAll(oo=>oo.map(o=>o.value)),['imagenet','cifar100','hlimage']);
  assert.equal(await page.locator('.lab-tabs a[href$="#imagenet"]').count(),1);
  assert.equal(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),'#imagenet');
  const canvas=()=>q('.im-slide canvas').evaluate(el=>el.toDataURL());
  const original=await canvas();
  await q('.step').click();
  await until('.runstate','Paused');
  await until('.im-line b','Line 1');
  await q('.step').click();
  await until('.im-line b','Line 2',300000);
  await until('.runstate','Paused');
  assert.equal(await q('.im-line output').textContent(),'Reading data.pt');
  console.log('Checkpoint transfer started');
  await run(false);
  await q('.exec-button').click();
  const operations=await q('.exec-list li code').allTextContents();
  assert.equal(operations.filter(c=>c.includes('e.scale')).length,9);
  const ordered=['e.scale','digest(dictionary)','engine.unpack','e.assign','e.pool','digest(data.pt)','e.center','e.score','e.final'];
  const checkpoints=ordered.map(name=>operations.findIndex(c=>c.includes(name)));
  assert(checkpoints.every((n,i)=>n>=0&&(!i||n>=checkpoints[i-1])),String(checkpoints));
  assert.equal(operations.filter(c=>c.includes('e.score')).length,20);
  assert(operations.filter(c=>c.includes('e.assign')).length>=18);
  assert(operations.at(-1).includes('e.final'));
  await q('.exec-button').click();
  assert.equal(await q('.im-truth strong').textContent(),'giant panda');
  assert.equal(await ranks('v63'),native[10][9]);
  assert.equal(await ranks('v62'),(await page.evaluate(async()=>(
    await (await fetch('lab/imagenet/examples.json')).json()).photos[10].v62)).join(' '));
  assert.equal(await ranks('before'),out[10][1]);
  assert.equal(await ranks('here'),out[10][2]);
  assert.equal(await q('li.hit').count(),1);
  await fit();
  await q('[data-layer=edge]').click();
  const edge=await canvas();
  assert.notEqual(original,edge);
  await q('[data-layer=map]').click();
  assert.notEqual(edge,await canvas());
  assert.notEqual(original,await canvas());
  const coords=await q('.im-layers output').innerText();
  await q('.im-slide canvas').focus();await page.keyboard.press('ArrowRight');
  assert.notEqual(coords,await q('.im-layers output').innerText());
  await q('.im-inspect').click();
  const details=q('.im-weights');
  await q('.im-byte mark').waitFor({state:'visible'});
  await fit();
  await q('.im-weights input').first().fill('991');
  await q('.im-weights input').last().fill('240');
  await q('.im-weights pre').first().filter({hasText:'i = 239071'}).waitFor();
  const other=out[10][2].split(' ')[1];
  await q('.im-weights select').selectOption(other);
  const heading=q('.im-ranks li').nth(1);
  const score=await heading.locator('b').innerText();
  await page.waitForFunction(s=>{
    const t=document.querySelector('.im-weights pre:last-of-type').textContent;
    return Math.abs(+t.split('=').pop()-s)<.006;
  },+score);
  const binary=await q('.im-byte mark').textContent();
  assert.match(binary,/^[01]{1,2}$/);
  assert.ok(await details.isVisible());
  const line=await q('.im-weights pre').first().innerText();
  assert.equal(Number(line.match(/ & \d = (\d)/)[1]),parseInt(binary,2));
  await q('[data-mode=source]').click();
  await q('.im-source pre').filter({hasText:'def classify'}).waitFor();
  assert.equal(hash(await q('.im-source pre').textContent()),'975d91b0dd980d7c88977646cca1c3472d02c4d3d7b74466a359ad1ecd4c5f80');
  await q('[data-mode=trace]').click();
  await q('.im-next').click();await until('.runstate','Ready');
  assert.equal(new URL(page.url()).searchParams.get('photo'),'32');
  assert.equal(await q('.im-nav span').textContent(),'2 / 10');
  await q('.im-prev').click();await until('.runstate','Ready');
  assert.equal(new URL(page.url()).searchParams.get('photo'),'11');
  await q('.im-group').selectOption('1');
  await until('.runstate','Ready');
  assert.equal(new URL(page.url()).searchParams.get('gallery'),null);
  assert.match(await page.locator('.im-selection-stats').textContent(),/giant panda.*Top.1 8\/10.*Top.5 8\/10/);
  await q('.im-next').click();await until('.runstate','Ready');
  await q('.im-next').click();await until('.runstate','Ready');
  assert.equal(new URL(page.url()).searchParams.get('photo'),'13');
  await run(false);
  assert.equal(await ranks('here'),out[12][2]);
  assert.notEqual(native[12][4],out[12][2].split(' ')[0]);
  await q('.reset').click();await until('.runstate','Ready');
  const requests=[];
  // Chrome may re-request the favicon after history.replaceState.
  const icon=new URL('assets/mark.svg',base).href;
  const track=r=>{
    if(r.url().split('?')[0]!==icon||r.method()!=='GET'||r.postDataBuffer()!=null)requests.push(r.url());
  };
  page.on('request',track);
  const [,offset,bytes]=native[21];
  await q('input[type=file]').first().setInputFiles({name:'input.jpeg',mimeType:'image/jpeg',
    buffer:data.subarray(+offset,+offset+Number(bytes))});
  await until('.runstate','Ready');
  assert.ok(await q('.im-truth').isHidden());
  assert.equal(new URL(page.url()).searchParams.get('photo'),null);
  await run(false);
  assert.equal(await ranks('here'),out[21][2]);
  page.off('request',track);
  assert.deepEqual(requests,[]);
  console.log('Scores, map, packed bits, source, reset and local photo passed');
  await q('.image-picker').selectOption('cifar100');
  await page.locator('.image-picker').filter({has:page.locator('option:checked[value="cifar100"]')}).waitFor();
  await page.locator('.image-picker').selectOption('hlimage');
  await page.locator('.image-picker').filter({has:page.locator('option:checked[value="hlimage"]')}).waitFor();
  await page.locator('.image-picker').selectOption('imagenet');
  await until('.runstate','Ready');
  await q('.toggle').click();
  await page.locator('.lab-tabs a[href$="#go63"]').click();
  await frame.waitFor({state:'detached'});
  assert.equal(new URL(page.url()).searchParams.get('photo'),null);
  assert.equal(new URL(page.url()).searchParams.get('gallery'),null);
  await page.goto(new URL('?lang=zh&photo=42#imagenet',base).href,{waitUntil:'domcontentloaded'});
  await until('.runstate','就绪');
  if(process.env.WEIGHTS){
    await q('.speed select').selectOption('fast');
    await q('.im-binary').setInputFiles(process.env.WEIGHTS);
    await until('.runstate','已完成');
  }else await run(true);
  assert.equal(await ranks('here'),out[41][2]);
  assert.equal(await ranks('v63'),native[41][9]);
  await q('.im-inspect').click();await q('.im-byte mark').waitFor();
  await fit();
  await q('.im-group').selectOption('8');
  await until('.runstate','就绪');
  assert.equal(new URL(page.url()).searchParams.get('photo'),'81');
  await q('.im-group').selectOption('7');await until('.runstate','就绪');
  assert.match(await page.locator('.im-selection-stats').textContent(),/意大利灵缇.*Top.1 2\/10.*Top.5 7\/10/);
  assert.deepEqual(errors,[]);
  console.log('English and Chinese, task switches, cancellation, 9 widths passed');
}finally{await browser.close()}
