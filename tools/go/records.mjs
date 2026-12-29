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

const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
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
  async function check(player,rival,game,color,n,plies,flag,score,view='en'){
    const u=new URL(base);
    u.hash='go-check';
    u.search=new URLSearchParams({player,rival,game,lang:view,move:'end'});
    await page.goto(u.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('[data-match=message]')?.dataset.flag,null,{timeout:180000});
    assert.equal(await find('message').getAttribute('data-flag'),flag);
    const message=await find('message').innerText();
    assert(message.includes(score),message);
    assert((await find('checked').innerText()).endsWith(n+' / '+n));
    assert.equal(await page.locator('.lab-tabs [aria-current]').count(),1);
    const [init,...commands]=await page.evaluate(()=>window.sent);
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
  await check('63-selected','gnu',248,2,0,0,'warn','Empty record');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
