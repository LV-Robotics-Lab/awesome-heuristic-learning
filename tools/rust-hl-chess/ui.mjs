import assert from 'node:assert/strict';
import {start} from '../nero/chrome.mjs';

const base=(process.env.BASE||'http://127.0.0.1:4325/').replace(/\/$/,'')+'/';
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1370,height:980},reducedMotion:'reduce'});
  page.setDefaultTimeout(16000);
  const errors=[],root=page.locator('.mc.rh');
  const e=k=>root.locator('[data-mc="'+k+'"]');
  const press=k=>e(k).click();
  const cell=q=>root.locator('[data-square="'+q+'"]');
  const ready=(ply=0)=>page.waitForSelector('.mc.rh[aria-busy=false][data-ply="'+ply+'"]');
  const open=async q=>{
    await page.goto(base+'?'+q+'#rust-hl-chess');
    await ready();
  };
  const fen=()=>root.locator('.mc-board').getAttribute('data-fen');
  const line=()=>root.getAttribute('data-line');
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.url().includes('/rust-hl-chess/')&&r.status()>=400)errors.push(r.url())});
  const widths=[320,355,400,560,600,820,855,1024,1370];
  async function resize(lang){
    for(const width of widths){
      await page.setViewportSize({width,height:980});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const problems=await root.evaluate(el=>{
        const bad=[...el.querySelectorAll('header,.mc-stack,.mc-side,.mc-hud,.mc-info,.mc-footer,.mc-controls,.mc-readout,.mc-scrub')]
          .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className||n.tagName,n.scrollWidth,n.clientWidth]);
        const r=el.querySelector('.mc-board').getBoundingClientRect();
        if(r.width<160||Math.abs(r.width-r.height)>1||el.scrollWidth>el.clientWidth+2)bad.push([r.width,r.height,el.scrollWidth,el.clientWidth]);
        return bad;
      });
      assert.deepEqual(problems,[],lang+' '+width+' '+JSON.stringify(problems));
    }
  }
  await open('chessAt=race');
  await press('reset');await ready();
  assert.equal(await e('speed').inputValue(),'1');
  assert.equal(await line(),'541');
  await press('line');assert.equal(await line(),'621');
  assert.match(await e('result').textContent(),/460 cp/);
  assert.match(await cell('a5').getAttribute('data-marks'),/focus/);
  assert.equal(await cell('a8').getAttribute('data-probe'),'');
  await press('calls');assert.match(await e('callsBody').locator('h3').textContent(),/analyze.*inspect.*evaluate_hl_detectors_white_pov/);
  await press('guide');assert.match(await e('guideBody').textContent(),/cannot reach a8/);
  await press('src');assert.equal(await e('file').inputValue(),'src/eval.rs');
  assert.match(await e('source').locator('.focus').textContent(),/460\.0/);
  await press('weights');assert.equal(await e('weightsBody').locator('tbody tr').count()>0,true);
  await e('weightsBody').locator('button').click();assert.equal(await e('weightsBody').locator('tbody tr').count(),824);
  await press('trace');
  await e('candidate').selectOption('a5a6');
  assert.match(await fen(),/^7k\/8\/P7/);assert.equal(await line(),'709');
  assert.equal(await e('value').textContent(),'+559.63');
  await resize('en');
  await press('return');assert.equal(await line(),'621');
  await press('finish');assert.equal(await line(),'1054');
  assert.equal(await e('move').textContent(),'a5 → a6');
  await press('line');await ready(1);assert.match(await fen(),/^7k\/8\/P7/);
  await press('undo');await ready();assert.match(await fen(),/^7k\/8\/8\/P7/);
  await e('position').selectOption('blockade');await ready();
  await e('speed').selectOption('4');await ready(3);
  assert.match(await e('turn').textContent(),/Draw/);
  await open('chessAt=start&chessSide=white&chessDepth=2');
  await e('speed').selectOption('4');
  await cell('e2').click();assert.match(await cell('e4').getAttribute('data-marks'),/spot/);
  await cell('e4').click();await ready(2);
  assert.match(await fen(),/ w /);
  await press('undo');await ready();assert.match(await fen(),/^rnbqkbnr\/pppppppp/);
  await press('b');await ready(1);
  assert.match(await fen(),/ b /);
  assert.equal(await cell('a1').evaluate(e=>e.style.gridColumn),'8');
  await open('lang=zh&chessAt=promotion&chessSide=white');
  await cell('a7').click();await cell('a8').click();
  assert.equal(await e('promotion').isVisible(),true);
  await press('promoten');await ready(1);assert.match(await fen(),/^N6k/);
  assert.match(await e('turn').textContent(),/和棋/);
  await press('undo');await ready();
  await resize('zh');
  await press('full');assert(await root.evaluate(e=>e.classList.contains('mc-big')));
  await page.keyboard.press('Escape');assert(!await root.evaluate(e=>e.classList.contains('mc-big')));
  await e('engine').selectOption('morue');
  await page.waitForURL(url=>url.hash==='#morue');
  await page.waitForSelector('.mc[data-kind=morue]');
  assert.equal(new URL(page.url()).hash,'#morue');
  assert.equal(new URL(page.url()).searchParams.get('chessAt'),null);
  assert.deepEqual(errors,[]);
  console.log('UI passed · '+browser.version()+' · EN + ZH · '+widths.join(', '));
}finally{await browser.close()}
