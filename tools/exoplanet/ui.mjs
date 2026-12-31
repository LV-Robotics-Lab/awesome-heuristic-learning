import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch} from './server.mjs';

const work=resolve(process.argv[2]||'validation');
const root=resolve(import.meta.dirname,'../../docs/lab/exoplanet');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const expected=json(resolve(work,'trace.json')),programs=json(resolve(root,'programs.json'));
const stars=json(resolve(root,'stars.json'));
const light=readFileSync(resolve(root,'flux.bin'));
const samples=['KIC_11804465','EPIC_212428509','KIC_9963461','TIC_140691463',
  'TIC_190271688','TIC_427761355','TIC_310854881','TIC_365509373','TIC_399724238','TIC_308522539',
  'KIC_3450040','TIC_387260717','TIC_387664866','KIC_2283362'];
const gold=expected.models.map(m=>readFileSync(resolve(work,m.size+'.bin')));
const report={layouts:[],examples:samples,originalStops:0,expandedStops:0,guideStops:0,callRows:0,comparisons:0};
function expectedVote(id,j){
  const at=stars.findIndex(s=>s[0]===id);
  const span=gold[j].length/stars.length;
  return !!gold[j].readDoubleLE(span*(at+1)-16);
}

await launch(work,async(page,base,version)=>{
  report.browser=version;
  const fail=[];
  page.on('pageerror',e=>fail.push(e.message));
  const stage=page.locator('.bench.exoplanet'),loc=s=>stage.locator(s),click=s=>loc(s).click();
  const wait=s=>page.waitForSelector('.bench.exoplanet'+s,{timeout:25000});
  const state=()=>stage.evaluate(n=>({...n.dataset}));
  const layout=async key=>{
    const errors=await stage.evaluate(n=>{
      const issues=[];
      const visible=e=>e.offsetWidth>0&&e.offsetHeight>0;
      const body=n.querySelector('.exo-body').getBoundingClientRect();
      for(const s of ['.exo-meta','.exo-tabs','.exo-probe','.exo-signal','.exo-slider',
        '.exo-array','.exo-views','.exo-light','.exo-sample','.exo-operation','.exo-readout',
        '.exo-sections','.exo-model-row','.exo-line>*','.exo-model-row>*','.exo-results .exo-columns>*']){
        for(const el of n.querySelectorAll(s))if(visible(el)){
          const b=el.getBoundingClientRect();
          if(b.left<body.left-1||b.right>body.right+1||el.scrollWidth>el.clientWidth+2){
            issues.push([s,el.textContent.slice(0,32),el.clientWidth,el.scrollWidth]);
          }
        }
      }
      const canvas=n.querySelector('.exo-light');
      if(!n.querySelector('.exo-signal').hidden&&(!visible(canvas)||canvas.height<130||canvas.width<200))
        issues.push('no chart');
      for(const el of n.querySelectorAll('.stage-head,.exo-meta,.exo-tabs,.exo-slider,.tools,.measure')){
        const boxes=[...el.children].filter(visible).map(e=>e.getBoundingClientRect());
        for(let i=0;i<boxes.length;i++)for(const a of boxes.slice(i+1)){
          const b=boxes[i];if(a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)
            issues.push([el.className,i,'overlap']);
        }
      }
      if(n.scrollWidth>n.clientWidth+2)issues.push('horizontal overflow');
      return issues.slice(0,6);
    });
    assert.deepEqual(errors,[],key+' '+JSON.stringify(errors));
    report.layouts.push(key);
  };
  const open=async params=>{
    await page.goto(base+'/?'+params+'#exoplanet',{waitUntil:'domcontentloaded'});
    await wait('[data-ready="true"][data-cursor="0"]');
    const opts=await loc('.exo-star option').evaluateAll(x=>x.map(o=>o.value));
    assert.equal(new Set(opts).size,1534);assert.equal(opts.length,1534);
    assert.deepEqual(opts.sort(),stars.map(r=>r[0]).sort());
  };
  const star=async id=>{
    await loc('.exo-star').selectOption(id);
    await wait('[data-star="'+id+'"][data-cursor="0"]');
    assert.equal(new URL(page.url()).searchParams.get('star'),id);
  };
  const model=async size=>{
    await loc('.exo-size').selectOption(String(size));
    await wait('[data-model="'+size+'"][data-cursor="0"]');
    assert.equal(new URL(page.url()).searchParams.get('model'),String(size));
  };
  const finish=async()=>{
    await click('.rv-end');await wait('[data-done="true"][data-checked="true"]');
    const a=await state();
    assert.equal(a.pred,String(expectedVote(a.star,programs.findIndex(m=>m.size===+a.model))));
    return a;
  };
  const range=(selector,i)=>loc(selector).evaluate((el,i)=>{el.value=i;el.dispatchEvent(new Event('input'))},i);
  const checkRows=async m=>{
    const raw=readFileSync(resolve(root,'upstream/'+m.file.split('/').at(-1)+'.txt'),'ascii').split('\n');
    const lines=readFileSync(resolve(root,'expanded/'+m.size+'.py.txt'),'ascii').split('\n');
    await click('[data-version=raw]');
    const mistakes=await stage.evaluate(async(n,{steps,raw,lines})=>{
      const $=s=>n.querySelector(s),seek=$('.rv-seek'),issues=[];
      const show=async i=>{seek.value=i;seek.dispatchEvent(new Event('input'));await Promise.resolve()};
      for(const [i,s] of steps.entries()){
        await show(i);
        const got=$('.rv-hot code mark')?.textContent,want=raw[s.raw-1].slice(...s.span);
        if(got!==want||$('.rv-raw .rv-hot code').textContent!==raw[s.raw-1])
          issues.push([s.pos,'original',got,want]);
        if(n.dataset.pos!==String(s.pos)||n.dataset.kind!==s.kind||
          $('.rv-row.on code')?.textContent!==lines[s.pos-1]||
          !$('.exo-operation').textContent.startsWith('L'+s.pos+' · ')||
          !$('.watch output').textContent||$('.watch output').textContent==='—')
          issues.push([s.pos,'expanded',$('.rv-row.on code')?.textContent,lines[s.pos-1]]);
        if(s.kind!=='pick'&&n.dataset.pred!=='')issues.push([s.pos,'early verdict']);
      }
      $('[data-version=guide]').click();
      for(const [i,s] of steps.entries()){
        await show(i);
        if(!$('.rv-guide .rv-hot h4')?.textContent.startsWith('L'+s.pos+' · '))issues.push([s.pos,'guide']);
      }
      return issues.slice(0,5);
    },{steps:m.steps,lines,raw});
    assert.deepEqual(mistakes,[]);
    report.originalStops+=m.steps.length;report.expandedStops+=m.steps.length;report.guideStops+=m.steps.length;
    await click('[data-version=trace]');await click('.exec-button');
    const rows=loc('.exec-list ol button');
    assert.equal(await rows.count(),m.steps.length);report.callRows+=m.steps.length;
    const target=m.size===141?2:15;
    assert.match(await rows.nth(target).textContent(),m.size===141?/k › std ×2/:/S › std/);
    await rows.nth(target).click();await wait('[data-cursor="'+target+'"]');
    assert.equal((await state()).kind,m.size===141?'factor':'feature');
    assert.equal((await state()).done,'false');await click('.rv-prev');await wait('[data-cursor="'+(target-1)+'"]');
    await click('.step');await wait('[data-cursor="'+target+'"]');
  };
  const compare=async id=>{
    await click('[data-pane=all]');
    await page.waitForSelector('.exoplanet .exo-results .exo-model-row:last-child');
    const rows=await loc('.exo-model-row').evaluateAll(list=>list.map(r=>[r.dataset.size,r.dataset.pred]));
    assert.deepEqual(rows,programs.map((m,j)=>[String(m.size),String(expectedVote(id,j))]));
    report.comparisons+=4;
  };
  await open('star=KIC_11804465&model=141');
  await layout('desktop');
  await click('.step');await wait('[data-pos="3"]');
  await click('.toggle');await wait('[data-pos="4"]');await click('.toggle');
  const frozen=await state();await page.waitForTimeout(470);assert.deepEqual(await state(),frozen);
  await click('.reset');await wait('[data-cursor="0"]');
  assert.equal(await loc('.rv-seek').getAttribute('max'),'0');
  for(const m of programs){
    await model(m.size);await finish();await checkRows(m);
    await click('[data-pane=steps]');await layout('ledger-'+m.size);
    if(m.size!==141){
      await click('.exo-sections [data-kind=term]');
      const terms=loc('.exo-values button');
      assert.equal(await terms.count(),m.size===896?14:m.size===970?26:30);
      await terms.nth(5).click();await wait('[data-pos="41"]');
      assert.equal(await loc('.exo-line[data-visited=true]').count(),6);
    }
  }
  for(const id of samples){await star(id);await compare(id)}
  await star('TIC_365509373');await model(141);
  const flat=await finish();assert.equal(flat.score,'NaN');assert.equal(flat.rank,'0');assert.equal(flat.pred,'false');
  await compare(flat.star);assert.match(await loc('.exo-result-note').textContent(),/NaN/);
  await loc('.exo-model-row[data-size="896"]').click();await wait('[data-model="896"][data-cursor="0"]');
  await layout('after-compare');
  await star('EPIC_212428509');await model(141);
  await click('[data-pane=steps]');await loc('.exo-values button').nth(4).click();
  await wait('[data-pos="8"]');assert.equal(await loc('.rv-seek').getAttribute('max'),'6');
  await click('[data-pane=light]');
  const i=stars.findIndex(r=>r[0]==='EPIC_212428509');
  for(const [ch,offset,last] of [['G',0,200],['L',201,80],['O',282,200],['E',483,200]]){
    await loc('.exo-channel').selectOption(ch);
    for(const k of [0,last/2,last]){
      await range('.exo-bin',k);
      const time=Number(await loc('.exo-light').getAttribute('data-time'));
      const span=ch==='L'?8*stars[i][3]:24*stars[i][2];
      assert.ok(Math.abs(time-(k/last-.5)*span)<1e-10);
      assert.equal(Number(await loc('.exo-sample').getAttribute('title')),light.readFloatLE((684*i+offset+k)*4));
      assert.equal((await state()).pos,'8');
    }
  }
  await click('.exo-next');await wait('[data-star="TIC_140691463"]');
  await click('.exo-prev');await wait('[data-star="EPIC_212428509"]');
  await range('.exo-at',37);assert.match(await loc('.exo-readout').textContent(),/^a\[37\]/);
  for(const lang of ['en','zh']){
    await open('lang='+lang+'&model=996&star=EPIC_212428509');
    await finish();
    for(const width of [1440,900,821,768,430,390,355,320]){
      await page.setViewportSize({width,height:width>800?900:844});
      await click('[data-pane=light]');await layout(lang+'-'+width+'-light');
      await click('[data-pane=steps]');await click('.exo-sections [data-kind=feature]');
      await layout(lang+'-'+width+'-features');
      await click('.exo-sections [data-kind=term]');await layout(lang+'-'+width+'-terms');
      await compare('EPIC_212428509');await layout(lang+'-'+width+'-compare');
    }
    await star('TIC_310854881');await model(141);await finish();
    await compare('TIC_310854881');await layout(lang+'-NaN');
  }
  await page.evaluate(()=>{location.hash='mnist'});
  await page.waitForFunction(()=>!document.querySelector('.exoplanet.bench'));
  const url=new URL(page.url());assert.equal(url.searchParams.has('star')||url.searchParams.has('model'),false);
  assert.deepEqual(fail,[]);
  console.log('Layout checks',report.layouts.length,'Stops',report.expandedStops,'Comparisons',report.comparisons);
  writeFileSync(resolve(work,'ui.json'),JSON.stringify(report,null,2)+'\n');
});
