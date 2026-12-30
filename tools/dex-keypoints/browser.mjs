// Verify the production Worker, source ranges, trace paths and scene timing.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const {rows}=JSON.parse(readFileSync(new URL('report.json',import.meta.url)));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1'
]});
try{
  const p=await browser.newPage({reducedMotion:'reduce'});
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(data.error)window.problem=data.error;
          if(!data.dex)return;
          window.packet=data;
          if(data.start)window.initial=data;
          window.frameCount=(window.frameCount||0)+1;
        });
      }
    };
  });
  const q=s=>p.locator(s);
  const mode=v=>q('.version [data-version="'+v+'"]').click();
  const choice=()=>q('.dk-program:enabled').waitFor();
  const state=()=>p.evaluate(()=>{
    const s=window.packet,d=s.dex;
    return {
      number:d.number,keypoints:d.keypoints?.length,row:d.hits.at(-1),tip:d.tip,
      sites:d.sites?.length,predicted:d.predicted?.length,clipped:d.clipped?.length,
      applied:[...d.applied],moved:s.pos.some((v,i)=>v!==initial.pos[i]),
      source:[...(CSS.highlights.get('piper-current')||[])].map(r=>r.toString()).join(''),
      done:s.done,verdict:d.verdict,ops:s.trace.ops.length,
      calls:s.trace.ops.at(-1)?.calls?.map(c=>c.path)||[]
    };
  });
  async function press(selector){
    const before=await p.evaluate(()=>frameCount);
    await q(selector).click();
    await p.waitForFunction(n=>window.frameCount>n||window.problem,before);
    assert.equal(await p.evaluate(()=>window.problem),undefined);
    return state();
  }
  async function layout(width){
    await p.setViewportSize({width,height:872});
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const bad=await p.evaluate(()=>{
      const selectors=['.hand-modes','.stage-head strong','.elapsed','.dk-controls','.dk-legend',
        '.dk-angle','.measure>span','.pool-finish','.home','.dex-options','.duration select'];
      const items=selectors.flatMap(s=>[...document.querySelectorAll(s)]).filter(e=>e.offsetWidth);
      const stage=document.querySelector('.stage').getBoundingClientRect();
      const failed=[];
      if(document.documentElement.scrollWidth>innerWidth)failed.push('page overflow');
      for(const [i,a] of items.entries()){
        const r=a.getBoundingClientRect();
        if(a.scrollWidth>a.clientWidth+1||r.left<stage.left-1||r.right>stage.right+1)failed.push('overflow '+a.className);
        for(const b of items.slice(i+1)){
          const s=b.getBoundingClientRect();
          if(s.top<r.bottom&&r.top<s.bottom&&s.left<r.right&&r.left<s.right)failed.push([a.className,b.className]);
        }
      }
      return failed;
    });
    assert.deepEqual(bad,[],'layout '+width+' '+JSON.stringify(bad));
  }
  async function finish(split,candidate){
    const expected=rows.find(r=>r.split===split&&r.candidate===candidate);
    const end=await press('.pool-finish');
    assert.ok(end.done);
    assert.equal(end.verdict.reward,expected.reward);
    assert.equal(end.verdict.frames,expected.frames);
    assert.equal(await q('.measure b').last().innerText(),expected.reward.toFixed(4));
    console.log(split,candidate,end.verdict.frames,end.verdict.reward);
  }
  for(const lang of ['en','zh']){
    const split=lang==='zh'?'dev':'test';
    await p.goto(new URL('?lang='+lang+'&dexHand='+split+'#dex-keypoints',base).href,{waitUntil:'domcontentloaded'});
    await choice();
    assert.equal(await q('.dk-joint option').count(),22);
    assert.equal(await q('.program-size').innerText(),'358 B');
    assert.equal(await p.evaluate(()=>initial.shapes.length),47);
    assert.equal((await state()).keypoints,undefined);
    for(const w of [320,342,360,375,394,415,460,580,768,900,1024,1280,1440])await layout(w);
    await layout(lang==='zh'?320:1280);
    await mode('raw');
    assert.equal(await q('.compact').evaluate(e=>e.firstChild.data.length),358);
    let s=await press('.step');
    assert.equal(s.row,-31);assert.equal(s.keypoints,63);
    assert.match(s.source,/enumerate\(points\)/);
    assert.ok(s.calls.some(k=>k.includes('sequences')));
    assert.ok(!s.moved&&!s.verdict&&s.tip==null);
    const visited=[];
    while(s.row!==-37){
      s=await press('.step');visited.push(s.row);
      assert.equal(s.number,1);
      if(s.row!==-37)assert.equal(s.moved,false);
      if(s.row===4){
        assert.match(s.source,/arctan2/);
        assert.ok(s.calls.some(k=>k.endsWith('evaluate › predict › arctan2')));
      }
      if(s.row===-35)assert.equal(s.clipped,22);
    }
    assert.equal(visited.filter(i=>i===8).length,4);
    assert.equal(visited.filter(i=>i===9).length,1);
    assert.match(s.source,/mj\.mj_forward/);
    assert.ok(s.moved&&s.tip==null&&!s.sites);
    await p.waitForTimeout(160);
    assert.deepEqual(await state(),s);
    s=await press('.step');
    assert.equal(s.sites,60);assert.ok(s.tip>0);assert.equal(s.verdict,null);
    await mode('guide');
    await q('.dk-joint').selectOption('17');
    assert.equal(await q('.dk-angle output').innerText(),s.applied[17].toFixed(3)+' rad');
    assert.equal(await q('.dk-scale i').count(),22);
    assert.equal(await q('.dk-scale i').nth(17).getAttribute('data-picked'),'');
    await q('.dk-visibility').click();
    assert.equal(await q('.dk-visibility').getAttribute('aria-pressed'),'false');
    await q('.dk-visibility').click();
    await mode('trace');
    await q('.exec-button').click();
    assert.match(await q('.exec-list').innerText(),/mj_forward/);
    await q('.exec-button').click();
    await finish(split,'solution');
    await layout(320);
    const reset=await press('.reset');
    assert.equal(reset.number,0);assert.equal(reset.moved,false);
    assert.equal(reset.verdict,null);
    const next=lang==='en'?'curl':'static';
    await q('.dk-program').selectOption(next);
    await choice();
    assert.equal(await q('.program-size').innerText(),next==='curl'?'250 B':'34 B');
    await finish(split,next);
    await press('.reset');
    await q('.dk-gesture').selectOption('mixed');await choice();
    await q('.dk-sample').selectOption('test-8');await choice();
    await layout(320);
    const subset=await press('.pool-finish');
    assert.equal(subset.verdict.frames,90);
    assert.equal(new URL(p.url()).searchParams.get('dexHand'),'test-8');
    await q('[data-hand="ball"]').click();
    await q('.duration select:enabled').waitFor();
    for(const name of ['dexHand','dexPolicy','dexMove'])assert.equal(new URL(p.url()).searchParams.has(name),false);
    assert.equal(await q('.program-size').innerText(),'103 B');
    for(const w of [320,375,415,805,1280])await layout(w);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
