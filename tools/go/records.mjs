// Validate the live record checker, the engine boundary and the exported SGF.
// Usage: HP_BROWSER=chrome node tools/go/records.mjs http://127.0.0.1:4198/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {RecordCheck} from '../../docs/lab/go63/archive.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4198/';

// A wrong decision must never be corrected from the known answer or followed
// by the reply from a different position. Exercise all stop conditions.
const tiny={color:2,moves:[20,21],margin:-7.5,trials:3,partial:false};
for(const reason of ['move','length','margin','trials','']){
  const test=new RecordCheck(tiny);
  assert.deepEqual(test.next(),{type:'play',move:20});
  test.accept({ply:1,moves:[20],finished:false});
  assert.deepEqual(test.next(),{type:'advance'});
  const choice=reason==='move'?22:21;
  test.accept({ply:2,moves:[20,choice],finished:reason!=='length',area:reason==='margin'?1:0,komi:7.5},
    {choice,fresh:reason==='trials'?4:3});
  assert.equal(test.failure,reason);
  assert.equal(test.matched,reason==='move'?0:1);
  assert.throws(()=>test.next(),/record-end/);
}
assert(new RecordCheck({...tiny,partial:true,moves:[]}).done);

const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Inspect messages sent by this page to its own Go worker.
  await page.addInitScript(()=>{
    const post=Worker.prototype.postMessage;
    window.sent=[];
    Worker.prototype.postMessage=function(msg,...rest){
      if(['advance','play','reset'].includes(msg.type))window.sent.push(msg);
      return post.call(this,msg,...rest);
    };
  });
  const find=k=>page.locator('[data-match="'+k+'"]');
  // A large model can take time to fetch. Measure a stalled page separately
  // from a slow game that keeps producing verified moves. Report load errors
  // promptly, including when running a source-only checkout offline.
  async function waitForRecord(target='end'){
    let last='',progress=Date.now();
    for(;;){
      const s=await page.evaluate(()=>{
        const text=k=>document.querySelector('[data-match="'+k+'"]')?.textContent||'';
        return {error:!!document.querySelector('.g-retry:not([hidden])'),status:text('status'),size:text('size'),
          message:text('message'),flag:document.querySelector('[data-match=message]')?.dataset.flag,
          moves:text('captures'),auto:text('auto')};
      });
      if(s.error||errors.length)throw Error(page.url()+' '+JSON.stringify({s,errors}));
      if(s.flag||target!=='end'&&s.moves.startsWith(target+' / ')&&s.auto==='Resume')return;
      const now=s.status+s.size+s.moves;
      if(now!==last){last=now;progress=Date.now()}
      if(Date.now()-progress>180000)throw Error('No record progress '+page.url()+' '+JSON.stringify(s));
      await page.waitForTimeout(160);
    }
  }
  async function check(player,rival,game,color,n,plies,flag,score,view='en'){
    const u=new URL(base);
    u.hash='go-check';
    u.search=new URLSearchParams({player,rival,game,lang:view,move:'end'});
    await page.goto(u.href,{waitUntil:'domcontentloaded'});
    await waitForRecord();
    assert.equal(await find('message').getAttribute('data-flag'),flag);
    const message=await find('message').innerText();
    assert(message.includes(score),message);
    assert((await find('checked').innerText()).endsWith(n+' / '+n));
    assert.equal(await page.locator('.lab-tabs [aria-current]').count(),1);
    const [init,...commands]=await page.evaluate(()=>window.sent);
    assert.equal(await find('rival').inputValue(),rival);
    const results=await find('results').getAttribute('href');
    assert(results.endsWith(rival==='rerun'?'/tools/go/rematch.csv':'/results/go.csv'));
    assert.equal(init.type,'reset');
    assert.deepEqual(init.moves,[]);
    assert.equal(commands.length,plies);
    let computed=0;
    for(const [index,cmd] of commands.entries()){
      const ours=index%2+1===color;
      assert.equal(cmd.type,ours?'advance':'play');
      assert.deepEqual(Object.keys(cmd).sort(),ours?['human','id','over','type']:['human','id','move','over','type']);
      if(ours)computed++;
    }
    assert.equal(computed,n);
    if(plies){
      const [file]=await Promise.all([page.waitForEvent('download'),find('save').click()]);
      const sgf=readFileSync(await file.path(),'utf8');
      assert(sgf.includes(' (recorded)]'));
      assert.equal(sgf.includes('Pachi 500 · rerun (recorded)]'),rival==='rerun');
      assert.equal(sgf.match(/;[BW]\[/g).length,plies);
      if(flag==='ok')assert(sgf.includes('RE['+score+']'));
      else assert(!sgf.includes('RE['));
    }else assert(await find('save').isDisabled());
    console.log(player,rival,game,computed,plies,message);
  }
  await check('62-start','pachi',1,1,237,474,'ok','W+248.5');
  await check('62-start','gnu',12,2,24,48,'warn','48');
  await check('63-start','gnu',2,2,24,48,'warn','48','zh');
  await check('62-selected','pachi',455,1,198,396,'ok','W+30.5');
  await check('63-selected','pachi',1,1,238,476,'ok','B+3.5','zh');
  await check('63-selected','rerun',1,1,183,366,'ok','W+10.5');
  await check('63-selected','rerun',2,2,191,383,'ok','W+25.5','zh');
  await check('63-selected','gnu',248,2,0,0,'warn','Empty record');
  // A shared position must be reached from the empty board. The running
  // program supplies White's 86 decisions, including the disputed move.
  const seek=new URL('?lang=en&player=63-selected&rival=rerun&game=20&move=172#go-check',base);
  await page.goto(seek.href,{waitUntil:'domcontentloaded'});
  await waitForRecord(172);
  assert.match(await find('captures').textContent(),/172 \/ 404/);
  const log=await page.evaluate(()=>window.sent);
  assert.equal(log.length,173);
  assert.deepEqual(log[0].moves,[]);
  for(const [index,msg] of log.slice(1).entries()){
    assert.equal(msg.type,index%2?'advance':'play');
    assert.equal('move' in msg,index%2===0);
  }
  assert((await find('checked').textContent()).endsWith('86 / 202'));
  assert((await find('message').textContent()).includes('J13'));
  const top=await find('candidates').locator('[data-p]').evaluateAll(rows=>
    rows.slice(0,2).map(r=>[r.children[0].textContent,+r.children[3].textContent]));
  assert.deepEqual(top,[['J13',857],['E13',615]]);
  const comparison=await find('summary').innerText();
  assert(comparison.includes('801')&&comparison.includes('729'));
  await find('step').click();
  await page.waitForFunction(()=>document.querySelector('[data-match=captures]')?.textContent.includes('173 / 404'));
  assert(!(await find('summary').innerText()).includes('801'));
  assert.equal(await find('summary').getAttribute('data-phase'),'recorded');
  assert.equal(await find('candidates').locator('[data-p]').count(),0);
  assert.equal(await find('calls').locator('[data-origin=record]').count(),1);
  console.log('Game 20, move 172',top);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
