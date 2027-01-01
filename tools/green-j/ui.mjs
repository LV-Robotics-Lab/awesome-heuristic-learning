/** Isolated headless Chrome. Local source fallback and the gallery worker run offline. */
import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {launch} from './serve.mjs';

const shots=process.env.GJ_SCREEN;
const pins=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../docs/lab/green-j/pins.json')));
const digest=s=>createHash('sha256').update(s).digest('hex');

await launch(async(page,origin,chrome,corrupt)=>{
  const report={chrome,passes:[],sizes:[],picker:{}};
  const b=page.locator('.bench.green-j');
  const on=s=>b.locator(s);
  const click=s=>on(s).click();
  const assertMask=async k=>{
    const equal=await b.evaluate((bench,k)=>{
      const {rgb,mask}=window.gj;
      const ctx=bench.querySelector('.piper-camera canvas').getContext('2d');
      const image=ctx.getImageData(0,0,320,240).data;
      return rgb.length===230400&&rgb.every((v,i)=>{
        const at=Math.floor(i/3);
        return image[at*4+i%3]===(k<0?v:(mask[at]&(1<<k))?255:0);
      });
    },k);
    assert(equal,'Camera display mismatch');
  };
  const screenshot=async(name,el=b)=>{
    if(shots)await el.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});
  };
  const wait=async(stage,trial)=>{
    await page.waitForFunction(([stage,trial])=>{
      if(document.querySelector('.bench .failure'))return true;
      const s=window.gj?.packet;
      if(!s||!document.querySelector('.gj-jump')||trial&&window.gj.start.options.revision!==trial)return false;
      if(stage==='load')return s.start===true;
      if(stage==='done')return s.done;
      return s.paired.stage===stage;
    },[stage,trial]);
    if(await on('.failure').count())throw Error(await on('.failure').innerText());
    const x=await packet();
    assert.equal(x.ms,2*x.steps);
    if(stage!=='load'&&stage!=='done')assert.equal(x.kind,stage);
    return x;
  };
  const packet=()=>page.evaluate(()=>{
    const {packet:s}=window.gj,p=s.paired;
    const listing=document.querySelector('.bench .listing');
    const line=Array.from(listing.children).findIndex(e=>e.classList.contains('on'));
    if(s.line!==line)throw Error('Wrong trace mark '+s.line+' vs '+line);
    return {steps:p.steps,kind:p.stage,line:p.line,op:s.line,calls:s.trace.ops.at(-1)?.calls?.map(e=>e.path),
      ms:Math.round(Number(s.time.split(' ')[0])*1000),pass:p.pass,frames:p.frames,shifts:p.shifts,
      seen:s.green.seen,u:s.green.latest};
  });
  const ready=async(rev)=>{
    await wait('load',rev);
    await on('.step:not(:disabled)').waitFor();
    const shape=await page.evaluate(()=>{
      const {start:{options},packet}=window.gj;
      const colors={};
      for(const s of packet.shapes){
        if(!/^[JEPA]$/.test(s.body))continue;
        colors[s.body]??=s.color;
        if(colors[s.body].join(',')!==s.color.join(','))throw Error('Inconsistent paint');
      }
      return {options:{layout:options.layout,revision:options.revision,paint:options.paint},colors};
    });
    const palette={J:[18,45,88],E:[20,72,36],P:[86,13,17],A:[95,80,15]};
    Array.from('JEPA').forEach((n,k)=>assert.deepEqual(shape.colors[n].slice(0,3).map(x=>Math.round(x*100)),palette[shape.options.paint[k]]));
    return shape.options;
  };
  const choose=async(key,id)=>{
    const old=await page.evaluate(()=>window.gj.serial);
    await on('.table-'+key).selectOption(id);
    await page.waitForFunction(n=>window.gj?.serial>n,old);
    return ready();
  };
  async function fit(width,lang){
    await page.setViewportSize({width,height:width>1000?1024:884});
    const dimensions=await b.evaluate(bench=>{
      const rect=el=>el.getBoundingClientRect();
      const header=Array.from(bench.querySelectorAll('.stage-head select, .stage-head .elapsed'),rect);
      const overlap=header.some((a,i)=>header.slice(i+1).some(b=>
        Math.min(a.right,b.right)-Math.max(a.left,b.left)>.6&&
        Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.6));
      const v=bench.querySelector('.viewport'),h=bench.querySelector('.stage-head');
      const insp=bench.querySelector('.gj-inspect'),sheet=document.querySelector('.gj-comparison');
      return {overlap,overflow:Math.max(bench.scrollWidth-bench.clientWidth,h.scrollWidth-h.clientWidth,
        v.scrollWidth-v.clientWidth,insp.scrollWidth-insp.clientWidth,sheet.scrollWidth-sheet.clientWidth)};
    });
    assert(!dimensions.overlap,JSON.stringify({width,dimensions}));
    assert(dimensions.overflow<2,JSON.stringify({width,dimensions}));
    report.sizes.push({lang,width,...dimensions});
  }
  async function finish(){
    await click('.pool-finish');
    const p=await wait('done');
    assert(p.kind==='score'||p.kind==='timeout');
    const cell=page.locator('.gj-comparison button[aria-current]');
    assert.equal(await cell.textContent(),(p.pass?'✓ ':'× ')+p.steps+' · '+p.frames.reduce((a,b)=>a+b,0));
    report.passes.push({url:new URL(page.url()).search,pass:p.pass,steps:p.steps,frames:p.frames,shifts:p.shifts});
    return p;
  }
  // A passive observer of existing worker messages. It does not change a command or sensor value.
  await page.addInitScript(()=>{
    let serial=0;
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',e=>{
          const s=e.data;
          if(!s?.paired)return;
          const run=window.gj;
          run.packet=s;
          if(s.reset){run.rgb=null;run.mask=null}
          if(s.paired.pixels)run.rgb=s.paired.pixels;
          if(s.green.mask)run.mask=s.green.mask;
        });
      }
      postMessage(packet,...rest){
        if(packet.action==='start'&&packet.id==='green-j')window.gj={serial:++serial,start:packet};
        return super.postMessage(packet,...rest);
      }
    };
  });
  try{
    await page.goto(origin+'/?revision=301&layout=84&paint=EPJA#green-j');
    await ready('301');
    assert.equal(await page.locator('.gj-comparison button').count(),27);
    assert.equal(await page.locator('.gj-comparison button.gj-pass,.gj-comparison button.gj-miss').count(),0);
    await click('.step');
    const q=await wait('request');
    assert.equal(q.seen,0);assert(q.calls.some(x=>x.endsWith(' › Q')));
    await click('.step');
    const see=await wait('see');
    assert.equal(see.seen,1);assert.equal(see.u,null);
    assert(see.calls.some(x=>x.endsWith(' › render')));
    await assertMask(-1);
    await click('.step');
    const head=await wait('head');
    assert.deepEqual(head.u.mapping,[1,2,0,3]);
    assert.equal(head.u.cost.length,4);assert.equal(head.u.policyLine,51);
    assert.equal(head.ms,0);
    await click('.exec-button');
    const calls=await on('.exec-list').innerText();
    assert(calls.includes('policy.send')&&calls.includes('render')&&calls.includes('Q'));
    await click('.exec-button');
    await click('.gj-badge');
    await screenshot('choice');
    await fit(1420,'en');
    await on('.gj-mask').nth(1).click();
    await assertMask(1);
    await click('.gj-rgb');await assertMask(-1);
    await click('.gj-joints');
    assert((await on('.gj-ctrl').innerText()).includes('q6'));
    await click('.gj-vision');
    await click('.gj-branch');
    const branch=await page.evaluate(()=>Array.from(CSS.highlights.get('gj-source-branch'),r=>r.toString()));
    await click('.gj-badge');
    const raw=await on('.compact').evaluate(el=>el.firstChild.data);
    assert.equal(digest(raw),pins.files['edits/301.py']);
    const marked=await page.evaluate(()=>['piper-current','piper-visits'].map(k=>Array.from(CSS.highlights.get(k),r=>r.toString())));
    assert.equal(marked[0][0],raw.split('\n')[head.line-1]);
    assert(marked[1].includes(raw.split('\n')[40]));
    assert.equal(branch[0],raw.split('\n')[40]);
    await page.waitForFunction(()=>{
      const range=Array.from(CSS.highlights.get('gj-source-branch'))[0].getBoundingClientRect();
      const box=document.querySelector('.scrollcode').getBoundingClientRect();
      return range.top>=box.top&&range.top<box.bottom;
    },null,{timeout:3000});
    await screenshot('original');
    await click('.step');assert.equal((await wait('ctrl')).ms,0);
    await click('.step');assert.equal((await wait('step')).ms,2);
    await click('[data-version="guide"]');
    assert((await on('.guide-text').innerText()).includes('templates'));
    await click('[data-version="trace"]');
    await click('.toggle');
    await page.waitForFunction(()=>window.gj.packet.paired.steps>=220);
    await click('.toggle');
    const moving=await packet();assert(moving.steps>1);
    await click('.reset');await wait('');
    await click('.gj-jump');const again=await wait('head');
    assert.deepEqual(again.u,head.u);
    await screenshot('green');
    assert.equal((await finish()).pass,true);
    await screenshot('pass');
    await page.locator('.gj-comparison summary').click();
    await page.locator('.gj-comparison tbody tr').nth(2).locator('button').nth(2).click();
    await ready('302');
    await click('.gj-jump');
    const area=await wait('head');
    assert.deepEqual(area.u.counts,head.u.counts);
    assert.notEqual(area.u.mapping[0],1);
    report.first={countsBGRY:head.u.counts,assignment301:head.u.mapping,assignment302:area.u.mapping,
      costs301:head.u.cost,centroid301:head.u.center,centroid302:area.u.center};
    assert.equal((await finish()).pass,false);
    assert.equal(await page.locator('.gj-comparison .gj-pass').count(),1);
    assert.equal(await page.locator('.gj-comparison .gj-miss').count(),1);
    await screenshot('miss');
    await screenshot('table',page.locator('.gj-comparison'));
    assert.equal((await choose('paint','PEJA')).paint,'PEJA');
    await click('.gj-jump');assert.equal((await wait('head')).u.mapping[0],2);
    assert.equal((await choose('layout','6')).layout,6);
    await click('.gj-jump');await wait('head');
    assert.equal((await finish()).shifts,2);
    await page.goto(origin+'/?lang=zh&revision=308&layout=6&paint=EPJA#green-j');
    await ready('308');
    assert((await on('.gj-jump').innerText()).includes('腕'));
    await click('.gj-jump');const wrist=await wait('wrist');
    assert(wrist.u.scores.length===4&&wrist.u.destination!==null);
    await click('.gj-badge');
    for(const w of [1024,820,390,320])await fit(w,'zh');
    await screenshot('wrist-mobile');
    await click('.gj-badge');
    await screenshot('mobile');
    await page.setViewportSize({width:1290,height:930});
    corrupt();
    await page.goto(origin+'/?revision=306&layout=84&paint=EPJA#green-j');
    const input=on('.gj-source input');
    await input.waitFor();
    await input.setInputFiles({name:'306.py',mimeType:'text/plain',buffer:Buffer.alloc(4521,32)});
    await page.waitForFunction(()=>document.querySelector('.gj-source')?.textContent.includes('SHA-256'));
    report.picker.rejected=true;
    await input.setInputFiles(resolve(process.env.GJ_ORIG,'edits/306.py'));
    await ready('306');await click('.gj-jump');
    const loaded=await wait('head');
    assert.equal(loaded.u.cost.length,4);
    report.picker.loaded='306.py';
    await page.goto(origin+'/?revision=305&layout=84&paint=JEPA#green-j');
    await click('.gj-source button');
    await ready('yq');report.picker.bundled=true;
    await click('[data-version="raw"]');
    assert.equal(digest(await on('.compact').evaluate(el=>el.firstChild.data)),pins.baseline);
    await click('.step');await wait('request');
    await click('.reset');await wait('');
    await click('.step');await wait('request');
    await click('.step');await wait('see');
    await click('.reset');await wait('');
    await click('.gj-jump');const yq=await wait('head');
    assert.deepEqual(yq.u.mapping,[0,1,2,3]);
    console.log(JSON.stringify(report,null,2));
  }catch(e){
    console.error((await b.textContent().catch(()=>''))?.slice(-680));
    await screenshot('error').catch(()=>{});
    throw e;
  }
});
