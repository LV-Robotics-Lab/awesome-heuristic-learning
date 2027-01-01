// AGPL-3.0-only · Playwright against docs/ or Pages. node ui.mjs BASE/
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4322/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
try{
  const p=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.setDefaultTimeout(15000);
  const q=s=>p.locator(s),node=k=>q('[data-mc="'+k+'"]'),txt=k=>node(k).textContent();
  const attr=k=>q('.mc').getAttribute('data-'+k),click=k=>node(k).click(),sq=s=>q('[data-square="'+s+'"]').click();
  const fen=()=>q('.mc-board').getAttribute('data-fen');
  async function ready(selector=''){
    await q('.mc[aria-busy="false"]'+selector).waitFor();
    assert.ok(!await node('loading').isVisible(),await txt('loading'));
    assert.equal(await q('.mc-cell').count(),64);
    assert.deepEqual(errors,[]);
  }
  async function open(at,selector=''){
    await p.goto(base+at,{waitUntil:'domcontentloaded'});await ready(selector);
  }
  async function settled(){
    await ready('[data-play="end"]');
    assert.equal(await attr('stage'),await node('seek').getAttribute('max'));
  }
  async function change(k,value,selector=''){
    await node(k).selectOption(value);
    await ready(selector);
  }
  async function through(){
    if(!await node('finish').isDisabled())await click('finish');
    await settled();
  }
  async function widthSweep(){
    const errors=[];
    for(const width of [1440,1232,1111,1024,900,821,820,660,561,540,414,390,375,360,320]){
      await p.setViewportSize({width,height:930});
      const problems=await p.evaluate(()=>{
        const list=[];
        const root=document.querySelector('.mc'),board=root.querySelector('.mc-board').getBoundingClientRect();
        const dim=x=>Math.round(x);
        if(Math.abs(board.width-board.height)>1.1||board.width<202)list.push(['board',dim(board.width),dim(board.height)]);
        for(const s of ['.mc','.mc-left','.mc-right','.mc-body','.mc-board','.mc-side','.mc-left header','.mc-hud','.mc-right header','.mc-stack','.mc-controls','.mc-footer','.mc-readout','.mc-info','[data-mc=traceBody]','[data-mc=weightsBody]','[data-mc=guideBody]','[data-mc=callsBody]']){
          const e=document.querySelector(s);
          if(e&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+2)list.push([s,e.scrollWidth-e.clientWidth]);
        }
        const b=root.querySelector('.mc-body').getBoundingClientRect(),f=root.querySelector('.mc-footer').getBoundingClientRect();
        if(f.y<b.bottom-1)list.push(['overlap',dim(b.bottom-f.y)]);
        return list;
      });
      if(problems.length)errors.push([width,problems]);
    }
    assert.deepEqual(errors,[]);
    await p.setViewportSize({width:1440,height:980});
  }
  await open('?chess=king&chessAt=last#morue');
  await settled();
  assert.equal(await attr('best'),'f1f2');
  assert.equal(await q('.mc-arr').count(),2);
  assert.match(await txt('v0'),/g1/);
  assert.match(await txt('note'),/59 \/ 113/);
  await widthSweep();
  await click('v0');assert.equal(await attr('best'),'f1g1');
  await click('v1');await click('change');await settled();
  assert.equal(await node('depth').inputValue(),'3');assert.notEqual(await attr('prefix'),'');
  await click('sample');await node('jump').fill('113');await click('jumpgo');await ready();
  assert.equal(await txt('sample'),'113/113');
  await click('next');await ready();assert.equal(await txt('sample'),'1/113');
  await change('position','pair');await through();
  assert.equal(await attr('best'),'a3c5');
  assert.match(await txt('v1'),/d6/);
  await click('weights');
  assert.match(await q('.mc-pst + p').textContent(),/Bishop/i);
  assert.equal(await q('.mc-pst button').count(),64);
  await q('.mc-pst [data-at=a3]').click();
  assert.equal(await q('.mc-cell[data-probe]').first().getAttribute('data-square'),'a3');
  await widthSweep();await click('trace');
  await q('.mc-visit').first().click();
  assert.equal(await attr('focus'),'eval-41');
  await click('src');assert.equal(await q('[data-mc=source] .focus').getAttribute('data-ln'),'41');
  await click('calls');assert.match(await txt('callsBody'),/BasicEval/);
  await click('guide');assert.match(await txt('guideBody'),/Bishop pairs/);
  await click('trace');await click('line');assert.match(await attr('focus'),/^search/);
  await change('position','dev');await through();assert.match(await txt('note'),/49 \/ 2,000/);
  await click('reset');await ready('[data-stage="0"]');
  assert.equal(await txt('value'),'0 cp');await click('line');
  await click('full');assert.equal(await q('.mc-big').count(),1);
  await p.keyboard.press('Escape');assert.equal(await q('.mc-big').count(),0);
  console.log('Morue · studies, source, tables, responsive layout');
  await open('?lang=zh&chess=dev&chessN=1692&chessAt=last#chess-sense');
  await settled();
  assert.equal(await attr('best'),'h3f4');assert.equal(await txt('nodes'),'634');
  await widthSweep();
  await q('[data-jump="121"]').click();
  assert.equal(await attr('focus'),'search.cpp-1307');assert.match(await txt('why'),/-120 = -120|−120 = −120/);
  await q('[data-jump="142"]').click();assert.match(await txt('why'),/-120 > -142|−120 > −142/);
  const calls=await q('.mc-row').count();
  await q('[data-row="0"]').click();
  const seen=[];
  for(let i=0;i<calls;i++){
    assert.equal(+await attr('step'),i);
    seen.push([await attr('focus'),await fen(),await txt('nodes')]);
    if(await attr('focus')==='eval.cpp-151'){
      await click('weights');await q('.mc-terms button').first().waitFor();
      assert.match(await txt('weightsBody'),/核对/);
      await q('.mc-terms button').nth(4).click();
      assert.match(await txt('weightsBody'),/table.bin/);
      await q('.mc-holes select').selectOption('4');
      await q('.mc-holes input').fill('167035');await q('.mc-holes input').press('Enter');
      assert.equal(await q('.mc-terms [aria-pressed=true]').getAttribute('data-index'),'167035');
      await widthSweep();await click('trace');
    }
    if(i+1<calls)await click('line');
  }
  assert.equal(new Set(seen.map(x=>x[1])).size,3);
  assert.deepEqual(seen.filter(([k])=>['search.cpp-1248','search.cpp-1264','search.cpp-1274'].includes(k)).length>=2,true);
  await change('depth','20000');await through();
  assert.equal(await txt('nodes'),'20,009');assert.equal(await attr('best'),'a3c2');
  await q('[data-jump="344"]').click();
  assert.equal(await attr('focus'),'search.cpp-1298');assert.equal(await txt('value'),'—');
  await change('engine','morue','[data-kind="morue"]');
  assert.equal(await node('position').inputValue(),'dev');
  assert.equal(await txt('sample'),'1692/2000');
  await change('engine','chess-sense','[data-kind="sense"]');
  console.log('ChessSense · every recorded row of candidate 142, retry, interrupted search, weights, switching engines');
  for(const id of ['morue','chess-sense']){
    await open('?chess=start&chessSide=w&chessDepth=2#'+id,'[data-play="user"]');
    await sq('e2');await sq('e4');
    await ready('[data-turn="b"]');await node('speed').selectOption('4');
    await ready('[data-play="user"]');assert.match(await attr('prefix'),/^e2e4-....$/);
    await click('undo');await ready('[data-turn="w"]');assert.equal(await attr('prefix'),'');
    await change('position','castle');
    await sq('e1');await sq('g1');await ready('[data-prefix^="e1g1"]');
    await change('position','ep');await sq('e5');await sq('d6');await ready('[data-prefix^="e5d6"]');
    await change('position','promote');await sq('c7');await sq('c8');
    await click('cancel');await sq('c8');await click('promoten');
    await ready('[data-status="insufficient"]');assert.match(await fen(),/^2N5/);
    await click('b');await ready();await change('position','black');
    await sq('c2');await sq('c1');await click('promoteb');
    await ready('[data-status="insufficient"]');assert.match(await fen(),/2b5 w/);
    await change('position','mate');await sq('d8');await sq('h4');await ready('[data-status="mate"]');
    await open('?chess=start&chessMoves=g1f3-g8f6-f3g1-f6g8-g1f3-g8f6-f3g1-f6g8#'+id,'[data-status="repeat"]');
    await open('?chess=start&chessDepth=1#'+id);
    await node('speed').selectOption('4');
    await ready('[data-play="end"]');
    await click('run');await ready('[data-play="running"]');
    await click('reset');await ready('[data-play="paused"]');
    assert.equal(await attr('stage'),'0');assert.equal(await attr('step'),'0');
    console.log(id+' · human vs engine, undo, legality, promotion, checkmate, repetition, autoplay');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
