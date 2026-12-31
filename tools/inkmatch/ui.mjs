// Exercise the same controls a reader uses. Only author PNGs or a locally
// drawn query reach the worker. The CSV below is read by this test process.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {launch} from './server.mjs';

const records=process.env.INK_RECORDS||new URL('./queries.csv',import.meta.url);
const armRecords=process.env.INK_ARM_RECORDS||new URL('./queries-arm64.csv',import.meta.url);
const expected=new Map(),metrics=['pocket','full','lite'];
for(const [mode,file] of [['numpy',records],['arm64',armRecords]]){
  const [head,...lines]=readFileSync(file,'utf8').trim().split('\n');
  const keys=head.split(',');
  for(const line of lines){
    const row=Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v]));
    expected.set([mode,row.split,row.episode,row.query].join(),row);
  }
}
const root='.bench.inkmatch';
const shots=process.env.INK_SCREEN;
if(shots)mkdirSync(shots,{recursive:true});
await launch('.',async(page,base,browser)=>{
  page.setDefaultTimeout(30000);
  const errors=[],issues=[],report={browser,layouts:[],checks:0,decisions:[],drawings:[],calls:0,displayedTerms:0,scaleChecks:0};
  page.on('pageerror',err=>errors.push(err.message));
  const bench=page.locator(root),find=q=>bench.locator(q);
  const click=q=>find(q).click(),read=()=>bench.evaluate(n=>({...n.dataset}));
  const shot=async name=>{if(shots)await bench.screenshot({path:shots+'/'+name+'.png'})};
  const resize=width=>page.setViewportSize({width,height:width>=820?980:896});
  const state=async(attrs={})=>{
    const result=await page.waitForFunction(([root,keys])=>{
      const n=document.querySelector(root);
      if(!n)return;
      const issue=n.querySelector('.rv-wait small');
      if(issue)return {why:issue.textContent};
      const v={...n.dataset};
      if(v.ready==='true'&&Object.keys(keys).every(k=>String(keys[k])===v[k]))return v;
    },[root,attrs]);
    const v=await result.jsonValue();
    assert.ok(!v.why,v.why);
    return v;
  };
  const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function layout(lang,where=''){
    await frame();
    const checked=await bench.evaluate(b=>{
      const issues=[];
      const box=e=>e.getBoundingClientRect(),name=e=>e.className||e.nodeName;
      for(const p of b.querySelectorAll('.stage-head,.im-choose,.im-power,.im-example,.im-links,.im-hero,.im-result,.im-tiles,.im-toolbar,.measure,.tools,.editor-head,.im-overlay header,.im-input')){
        if(!p.clientWidth)continue;
        const rect=box(p),children=Array.from(p.children).filter(x=>x.offsetWidth>0&&x.offsetHeight>0);
        for(const [k,child] of children.entries()){
          const a=box(child);
          if(a.left<rect.left-1||a.right>rect.right+1||a.top<rect.top-1||a.bottom>rect.bottom+1)
            issues.push([name(p),'outside',name(child)]);
          if(child.matches('button')&&child.scrollWidth>child.clientWidth+2)
            issues.push([name(p),'button clipped',name(child)]);
          for(const other of children.slice(k+1)){
            const c=box(other);
            if(Math.min(a.right,c.right)>Math.max(a.left,c.left)+1&&Math.min(a.bottom,c.bottom)>Math.max(a.top,c.top)+1)
              issues.push([name(p),'overlap',name(child),name(other)]);
          }
        }
      }
      const hero=b.querySelector('.im-field'),im=b.querySelector('.im-query');
      if(hero.clientWidth<109||hero.clientHeight<75||im.clientWidth<49||im.clientHeight<49)
        issues.push(['size',hero.clientWidth,hero.clientHeight,im.clientWidth,im.clientHeight]);
      if(b.clientWidth<b.scrollWidth-1||document.documentElement.scrollWidth>innerWidth+1)issues.push(['page width']);
      return {width:innerWidth,issues,stage:b.querySelector('.stage').clientWidth};
    });
    report.layouts.push([lang,checked.width,checked.stage,where]);
    for(const x of checked.issues)issues.push([lang,checked.width,where,...x]);
  }
  const pixels=q=>find(q).evaluate(c=>c.toDataURL());
  const open=async(lang,extra='')=>{
    await page.goto(base+'/?lang='+lang+'&split=fresh&episode=1&item=5&metric=pocket'+extra+'#inkmatch',
      {waitUntil:'domcontentloaded'});
    const v=await state({cursor:0,operation:'pixels',item:5});
    assert.equal(v.input,'Omniglot');
    assert.equal(v.archive,'network');
    assert.equal(await find('.im-recover').count(),0);
    const arm=extra.includes('pow=arm64');
    assert.equal(v.pow,arm?'arm64':'numpy');
    assert.equal(await find('.im-arm').getAttribute('aria-pressed'),String(arm));
    assert.equal(await find('.im-numpy').getAttribute('aria-pressed'),String(!arm));
    assert.equal(await find('.digit-picker').inputValue(),'inkmatch');
    assert.equal(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),'#mnist');
    assert.equal(await page.locator('.lab-tabs a[href="#inkmatch"]').count(),0);
    assert.equal(await find('.im-tile').count(),20);
    assert.equal(await find('.im-episode option').count(),94);
    assert.equal(await find('.im-item option').count(),20);
    await page.evaluate(()=>document.fonts.ready);
  };
  async function visit(kind,pos,file){
    const v=await state({operation:kind,line:pos});
    const row=find('.rv-row.on');
    assert.equal(await row.getAttribute('data-pos'),String(pos));
    assert.equal(await row.getAttribute('data-source'),file);
    assert.equal(await row.locator('output').textContent(),await find('.watch output').textContent());
    if(v.mode==='guide')assert.match(await find('.rv-guide .rv-hot h4').textContent(),new RegExp('^L'+pos+' '));
    if(v.mode==='raw'){
      assert.equal(await find('.rv-raw select').inputValue(),file);
      assert.equal(await find('.rv-srcrow.rv-hot i').textContent(),String(pos));
      assert.ok((await find('.rv-raw a').getAttribute('href')).endsWith('/'+file+'#L'+pos));
    }
    report.checks++;
  }
  async function decide(){
    const v=await read();
    if(v.decided!=='true')await click('.rv-end');
    await visit('review',128,'pocket_eval.py');
  }
  async function inspect(metric){
    await find('.im-method').selectOption(String(metrics.indexOf(metric)));
    const v=await state({metric,decided:true});
    const key=[v.pow,v.set,v.episode,v.item].join(),row=expected.get(key);
    assert.ok(row,key);
    if(row&&v.input==='Omniglot'){
      assert.equal(v.winner,row['browser_'+metric]);
      assert.equal(v.answer,row.truth);
      assert.equal(v.flag,String(row.browser_keep==='0'));
    }
    if(v.input==='canvas'){
      assert.equal(v.answer,'');
      assert.equal(await find('.im-tile[data-truth=true]').count(),0);
    }else{
      assert.equal(await find('.im-tile[data-truth=true] b').textContent(),v.answer);
    }
    assert.equal(await find('.im-tile[data-win=true] b').textContent(),v.winner);
    const title=await find('.im-tile[data-win=true]').getAttribute('title');
    const cost=Number(title.split(' · ')[1]);
    assert.ok(Number.isFinite(cost));
    assert.equal(Number(await find('.im-cost').getAttribute('title')),cost);
    const values=await find('.im-tile').evaluateAll(nodes=>nodes.map(el=>Number(el.title.split(' · ')[1])));
    assert.equal(Math.min(...values),cost);
    if(metric==='pocket'){
      const sorted=values.toSorted((a,b)=>a-b);
      const gap=sorted[1]-sorted[0];
      assert.equal(v.flag,String(gap<2));
      if(row&&v.input==='Omniglot')assert.equal(gap,Number(row.browser_pocket_gap));
    }
    const score=[v.pow,v.set,+v.episode,+v.item,metric,+v.winner,v.answer?+v.answer:null,v.flag==='true',cost];
    report[v.input==='canvas'?'drawings':'decisions'].push(score);
    return values;
  }
  async function draw(lang,path){
    await click('.im-pencil');
    const c=find('.im-input>canvas');
    await c.scrollIntoViewIfNeeded();
    const box=await c.boundingBox();
    assert.equal(await find('.im-use').isDisabled(),true);
    for(const stroke of path){
      for(const [k,[x,y]] of stroke.entries()){
        await page.mouse.move(box.x+x*box.width,box.y+y*box.height,{steps:k?6:1});
        if(!k)await page.mouse.down();
      }
      await page.mouse.up();
    }
    await layout(lang,'canvas');
    await shot(lang+'-input');
    assert.equal(await find('.im-use').isEnabled(),true);
    await click('.im-use');await state({input:'canvas'});
    await decide();
    return inspect('pocket');
  }
  try{
    for(const language of ['en','zh']){
      const zh=language==='zh';
      await resize(zh?390:1460);
      await open(language);
      console.error(language,'images');
      await visit('pixels',10,'trials.py');
      assert.equal((await read()).winner,'');
      assert.equal((await read()).answer,'');
      const png=await pixels('.im-query');
      for(const [kind,pos] of [['skeleton',19],['scale',25],['normalize',27],['samples',38]]){
        await click('.step');await visit(kind,pos,'geometry.py');
        if(kind==='scale'){
          assert.ok(!(await find('.exec-path').getAttribute('title')).includes('arm64_power'));
          assert.match(await find('.rv-row.on .statement code').textContent(),/np[.]maximum.*0[.]55.*0[.]45/);
          await click('.im-why');
          await find('.im-domain tbody tr:nth-child(104)').waitFor();
          assert.equal(await find('.im-domain .im-best').count(),0);
          await click('.im-back');report.scaleChecks++;
        }
      }
      const sample=await pixels('.im-field');
      await click('[data-version=guide]');await visit('samples',38,'geometry.py');
      await click('.step');await visit('ring',55,'geometry.py');
      await click('[data-version=raw]');await visit('ring',55,'geometry.py');
      await click('.rv-prev');await visit('samples',38,'geometry.py');
      assert.equal(await pixels('.im-field'),sample);
      await click('[data-version=trace]');
      await click('.im-fast');await visit('pair',37,'inkmatch.py');
      assert.equal((await read()).pair,'1');
      await click('.im-inspect');await visit('residual',192,'match.cpp');
      const fitted=await pixels('.im-field');
      await shot(language+'-alignment');
      await click('.im-reverse');assert.notEqual(await pixels('.im-field'),fitted);
      await click('.im-reverse');assert.equal(await pixels('.im-field'),fitted);
      await click('.im-inspect');await visit('gaps',213,'match.cpp');
      assert.notEqual(await pixels('.im-field'),fitted);
      await click('.im-inspect');await visit('residual',192,'match.cpp');
      assert.equal(await pixels('.im-field'),fitted);
      await click('[data-version=raw]');await visit('residual',192,'match.cpp');
      await click('[data-version=trace]');await click('.exec-button');
      const call=find('.exec-list li button').filter({hasText:'Basis.fit'}).last();
      assert.ok((await call.textContent()).includes('align2'));
      await shot(language+'-calls');
      await call.click();await visit('fit',207,'match.cpp');report.calls++;
      await click('.im-tile:nth-child(12)');await state({pair:12,selected:12});
      await visit('residual',192,'match.cpp');
      await click('.im-tile:nth-child(4)');await state({pair:4,selected:4});
      await visit('residual',192,'match.cpp');
      assert.equal((await read()).winner,'');
      await decide();
      assert.equal((await read()).winner,'4');
      assert.equal((await read()).answer,'12');
      await shot(language+'-decision');
      await click('.im-coeff');
      assert.equal(await find('.im-detail tbody tr').count(),16);
      const bytes=await find('.im-detail code').first().textContent();
      assert.equal(bytes,'73 01 14 21 d0 ff fd e0');
      await shot(language+'-pocket');
      await page.keyboard.press('Escape');
      for(const metric of metrics){
        await inspect(metric);
        await click('.im-coeff');
        const terms=await find('.im-detail tbody tr').count();
        assert.equal(terms,metric==='pocket'?16:metric==='full'?136:0);
        const actual=Number(await find('.im-cost').getAttribute('title'));
        if(terms){
          // Use the full precision values available on hover, not rounded text.
          const shown=await find('.im-detail tbody tr').evaluateAll(rows=>rows.map(row=>
            Array.from(row.querySelectorAll('td')).slice(1).map(cell=>Number(cell.title))));
          let sum=0;
          for(const [input,weight,product] of shown){
            assert.equal(input*weight,product);
            sum+=product;
          }
          assert.ok(Math.abs(actual-sum)<1e-10,metric+' dot product');
          assert.equal(Number((await find('.im-detail code').last().textContent()).split(' = ')[1]),actual);
          report.displayedTerms+=terms;
        }else{
          assert.equal(Number((await find('.im-detail code').last().textContent()).split(' = ')[1]),actual);
        }
        await click('.im-back');
      }
      await inspect('pocket');
      await click('.im-score');
      assert.equal(await find('.im-detail tbody tr').count(),20);
      assert.equal(await find('.im-detail .im-best').count(),3);
      await shot(language+'-scores');
      await click('.im-back');
      await click('.im-tile:nth-child(12)');await state({selected:12,decided:true});
      await click('.im-inspect');await visit('residual',192,'match.cpp');
      const rewind=await state({decided:false,pair:12});
      assert.equal(rewind.winner,'');
      assert.equal(rewind.answer,'');
      await click('.im-coeff');
      assert.equal(await find('.im-detail tbody tr').count(),0);
      await click('.im-back');
      await decide();
      await inspect('pocket');
      for(const width of [320,350,375,390,412,450,500,560,660,740,821,860,940,1080,1140,1280,1440,1680]){
        await resize(width);await layout(language);
        if(width===320||width===821)await shot(language+'-'+width);
      }
      await resize(zh?390:1420);
      await click('.enlarge');await layout(language,'expanded view');await click('.enlarge');
      await click('.reset');await state({operation:'pixels',cursor:0});
      assert.equal(await pixels('.im-query'),png);
      assert.equal((await read()).winner,'');
      await click('.im-lines');await click('.toggle');
      await page.waitForFunction(r=>Number(document.querySelector(r).dataset.cursor)>=2,root);
      await click('.toggle');
      const stopped=await read();
      await page.waitForTimeout(360);
      assert.equal((await read()).cursor,stopped.cursor);
      await click('.im-lines');
      await click('.im-miss');await state({item:10});
      await decide();await inspect('pocket');
      console.error(language,'selectors');
      if(!zh){
        // Let the standard autoplay complete the near-threshold case.
        await find('.speed select').selectOption('4');
        await find('.im-episode').selectOption('12');await state({episode:13,item:1});
        await find('.im-item').selectOption('7');await state({episode:13,item:8});
        await visit('review',128,'pocket_eval.py');
        await inspect('pocket');
        assert.equal((await read()).flag,'false');
        await shot('near-threshold');
        await click('.im-arm');await state({pow:'arm64',episode:13,item:8});
        await decide();await inspect('pocket');
        assert.equal((await read()).flag,'true');
        assert.equal(new URL(page.url()).searchParams.get('pow'),'arm64');
        await shot('near-threshold-arm64');
        await click('.im-numpy');await state({pow:'numpy'});await decide();
        await inspect('pocket');
        assert.ok(!new URL(page.url()).searchParams.has('pow'));
        for(const [e,q,model] of [[28,7,'full'],[73,3,'full'],[52,8,'lite']]){
          await find('.im-episode').selectOption(String(e-1));await state({episode:e,item:1});
          await find('.im-item').selectOption(String(q-1));await state({episode:e,item:q});
          await decide();await inspect(model);
          const before=(await read()).winner;
          await click('.im-arm');await state({pow:'arm64'});await decide();await inspect(model);
          assert.notEqual((await read()).winner,before);
          await click('.im-numpy');await state({pow:'numpy'});
        }
      }
      await find('.im-suite').selectOption('official');await state({set:'official',episode:1,item:1});
      await decide();
      assert.equal(await find('.im-episode option').count(),20);
      for(const metric of metrics)await inspect(metric);
      await find('.im-suite').selectOption('expanded');await state({set:'expanded',episode:1,item:1});
      await decide();
      assert.equal(await find('.im-episode option').count(),160);
      await inspect('pocket');
      await find('.im-episode').selectOption('159');await state({episode:160});
      await find('.im-item').selectOption('19');await state({item:20});
      await decide();await inspect('full');
      await click('.im-next');await state({episode:1,item:1});
      await decide();await inspect('lite');
      await shot(language+'-lite');
      const a=await draw(language,[[[.16,.2],[.77,.2],[.48,.84]]]);
      const b=await draw(language,[[[.15,.19],[.78,.8]],[[.16,.8],[.74,.18]]]);
      assert.notDeepEqual(a,b);
      await shot(language+'-drawing');
      const custom=await pixels('.im-query');
      await click('.im-arm');await state({pow:'arm64',input:'canvas'});
      await decide();await inspect('pocket');
      assert.equal(await pixels('.im-query'),custom);
      for(const width of [320,390,490,980,1440]){await resize(width);await layout(language,'Arm64')}
      await open(language,'&pow=arm64');
      await click('.step');await visit('skeleton',19,'geometry.py');
      await click('.step');await visit('scale',25,'geometry.py');
      assert.match(await find('.exec-path').getAttribute('title'),/arm64_power/);
      await shot(language+'-scale');
      const observed=await find('.rv-row.on .statement code').textContent();
      assert.match(observed,/scale = arm64_power.*arm64_power/);
      await click('.im-why');
      await find('.im-domain tbody tr:nth-child(104)').waitFor();
      const scale=await find('.im-detail').evaluate(n=>{
        const values=x=>JSON.parse(n.querySelector(x).textContent.split(' = ')[1]);
        const span=values('.im-span'),actual=values('.im-factors');
        const k=Math.max(...span);
        const val=(i,j)=>Number(n.querySelector('.im-domain tbody tr:nth-child('+i+') td:nth-child('+j+')').title);
        const calculated=span.map(i=>Math.fround(val(Math.max(1,i),2)*val(k,3)));
        return {span,actual,calculated};
      });
      assert.deepEqual(scale.actual,scale.calculated);report.scaleChecks++;
      assert.equal(await find('.im-domain .im-best').count(),new Set(scale.span.map(i=>Math.max(1,i))).size+1);
      await shot(language+'-table');
      await click('.im-links button:last-child');
      assert.equal(await find('.rv-raw select').inputValue(),'bridge.py');
      assert.match(await find('.rv-srcrow.rv-hot code').textContent(),/def arm64_power/);
      await click('[data-version=trace]');
      await decide();await inspect('pocket');
      await click('.im-why');
      await click('.im-example button:last-child');
      await state({pow:'arm64',set:'expanded',episode:36,item:12});
      await decide();await inspect('pocket');
      assert.equal((await read()).winner,'1');
      await click('.im-why');
      const armValue=JSON.parse((await find('.im-factors').textContent()).split(' = ')[1]);
      await click('.im-back');
      await click('.im-numpy');await state({pow:'numpy'});await decide();await inspect('pocket');
      assert.equal((await read()).winner,'6');
      await click('.im-why');
      await find('.im-domain tbody tr:nth-child(104)').waitFor();
      const stdValue=JSON.parse((await find('.im-factors').textContent()).split(' = ')[1]);
      const delta=JSON.parse(await find('.im-delta').getAttribute('title'));
      assert.deepEqual(delta,armValue.map((n,i)=>n-stdValue[i]));
      assert.ok(delta.some(x=>x!==0));
      report.scaleChecks++;
      report.example={armValue,stdValue,delta};
      await layout(language,'power terms');await shot(language+'-delta');
      await click('.im-example button:first-child');
      await state({pow:'numpy',set:'fresh',episode:13,item:8});
      await decide();await inspect('pocket');
      await find('.digit-picker').selectOption('mnist');
      await page.waitForSelector('.bench:not(.inkmatch)');
      const href=new URL(page.url());
      assert.equal(href.hash,'#mnist');
      for(const k of ['episode','item','metric','split','pow'])assert.ok(!href.searchParams.has(k),k);
    }
    assert.deepEqual(errors,[]);
    if(issues.length)console.error(JSON.stringify(issues));
    assert.deepEqual(issues,[]);
    console.log(JSON.stringify(report,null,2));
  }catch(e){
    console.error((await read().catch(()=>({}))),await find('.rv-wait').textContent({timeout:500}).catch(()=>''));
    if(shots)await page.screenshot({path:shots+'/error.png'});
    throw e;
  }
});
