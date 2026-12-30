// Default motion path, independently of gallery.mjs (reduced motion).
// WEIGHTS and JPEG_FIXTURES are optional, for offline testing of original bytes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4216/',dir]=process.argv.slice(2);
const data=process.env.JPEG_FIXTURES&&await readFile(process.env.JPEG_FIXTURES);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  if(process.env.WEIGHTS)await page.route('https://media.githubusercontent.com/**/imagenet/6.3/model/data.pt',r=>
    r.fulfill({path:process.env.WEIGHTS,headers:{'access-control-allow-origin':'*'}}));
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
  if(dir)await mkdir(dir,{recursive:true});
  // Capture independently at the receiver boundary. Assert the DOM is on
  // the same event and still contains no final answer on any earlier step.
  await page.addInitScript(()=>{
    window.framesSeen=[];
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        if(!String(args[0]).includes('imagenet'))return;
        this.addEventListener('message',({data:{ev}})=>{
          if(!ev)return;
          const e=ev;
          window.setTimeout(()=>{
            const el=document.querySelector('.imnet');
            if(!el||el.querySelector('.runstate').textContent==='Paused')return;
            const q=s=>el.querySelector(s);
            const items=e.leaders||e.pre||e.corrections||e.final;
            const expected=items?.map(x=>x.id);
            const received=Array.from(el.querySelectorAll('.im-ranks li'),li=>+li.title.match(/#(\d+)/)[1]);
            const errors=[];
            if(+el.dataset.stage!==e.line)errors.push('stage');
            if(q('.im-truth').hidden!==!e.final)errors.push('truth');
            if(q('.im-live').hidden!==Boolean(items))errors.push('inset');
            if(q('.im-ranks').hidden!==!items)errors.push('ranks');
            if(JSON.stringify(expected||[])!==JSON.stringify(received))errors.push('predictions');
            if(q('.im-trace .on')!==el.querySelectorAll('.im-trace .listing>div')[e.line])errors.push('highlight');
            if(e.batch){
              const k=e.batch.start,stop=e.batch.stop;
              const col=Math.floor(e.batch.width/2);
              const mid=Math.floor((k+stop-1)/2);
              const center=Math.floor(mid/e.batch.width)*e.batch.width+col;
              const i=(center>=k&&center<stop?center:mid)-k;
              const word=new Int32Array(e.batch.data.buffer)[i*2+1];
              if(!q('.im-layers output').textContent.includes(word+' · '))errors.push('pattern');
            }
            if(e.edge&&!q('.im-layers output').textContent.includes(e.edge.width+' × '+e.edge.height))errors.push('edge');
            window.framesSeen.push({errors,line:e.line,k:e.k,n:e.n,side:e.side,done:e.done,received});
          },0);
        });
      }
    };
  });
  const bench=page.locator('.imnet'),q=s=>bench.locator(s);
  const until=async (sel,ms=90000)=>{
    await page.waitForFunction(s=>document.querySelector(s)||document.querySelector('.imnet .im-progress.warning'),sel,{timeout:ms});
    if(!await page.locator(sel).count())throw Error(await q('.im-progress').getAttribute('title'));
  };
  const capture=async name=>{if(dir)await bench.screenshot({path:dir+'/'+name+'.png'})};
  const state=()=>bench.evaluate(el=>[el.dataset.stage,el.querySelector('.im-line output').textContent,
    ...Array.from(el.querySelectorAll('canvas'),node=>node.toDataURL())]);
  await page.goto(new URL('#imagenet',base).href,{waitUntil:'domcontentloaded'});
  await until('.imnet[data-stage="3"]',300000);
  await capture('edges');
  await until('.imnet[data-stage="5"]');
  await capture('patches');
  await until('.imnet[data-stage="6"]');
  await capture('pooled');
  await until('.imnet[data-stage="8"]');
  await capture('leaders');
  await until('.imnet[data-stage="11"]');
  await capture('final');
  const frames=await page.evaluate(()=>window.framesSeen);
  const counts=Array.from({length:12},(_,i)=>frames.filter(e=>e.line===i).length);
  console.log('Delivered events',counts);
  assert.deepEqual(frames.filter(x=>x.errors.length).slice(0,3),[]);
  assert.deepEqual(frames.filter(e=>e.line===3).map(e=>e.n),[480,384,288,204,144,102,72,51,36]);
  assert.deepEqual(frames.filter(e=>e.line===4).map(e=>e.side),[0,1]);
  assert.deepEqual(frames.filter(e=>e.line===8).map(e=>e.done),Array.from({length:20},(_,i)=>50*(i+1)));
  assert.deepEqual(await q('.im-ranks li').first().locator('span').textContent(),'giant panda');
  await page.setViewportSize({width:375,height:845});await capture('phone');
  await q('.im-next').click();await until('.imnet[data-stage="3"]');
  await q('.toggle').click();
  const a=await state();await page.waitForTimeout(450);
  assert.equal(JSON.stringify(a)===JSON.stringify(await state()),true);
  assert(await q('.im-ranks').isHidden());
  await q('.step').click();await page.waitForFunction(()=>document.querySelector('.imnet .runstate').textContent==='Paused');
  assert.notEqual((await state())[0],a[0]);
  await q('.toggle').click();await until('.imnet[data-stage="5"]');
  await q('.toggle').click();await q('[data-layer=edge]').click();await q('.step').click();
  await page.waitForFunction(()=>document.querySelector('.imnet .runstate').textContent==='Paused');
  assert.match(await q('.im-layers output').textContent(),/Pattern/);
  await capture('phone-step');
  await q('.reset').click();
  assert(await q('.im-ranks').isHidden());
  assert.equal(await bench.getAttribute('data-stage'),null);
  await q('.speed select').selectOption('fast');
  await q('.im-prev').click();await until('.imnet[data-stage="11"]');
  assert.equal(await q('.im-ranks li').first().locator('span').textContent(),'giant panda');
  await page.goto(new URL('?lang=zh&photo=90#imagenet',base).href,{waitUntil:'domcontentloaded'});
  await until('.imnet[data-stage="11"]',300000);
  await capture('chinese');
  assert.equal(await q('.runstate').textContent(),'已完成');
  assert.deepEqual(errors,[]);
  console.log('Autoplay, intermediate values, pause, step, reset, change and Chinese passed');
}finally{await browser.close()}
