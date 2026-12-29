// Match complete SGF exports from the running page to native GTP genmove.
// Usage: node tools/go/selfplay.mjs /checkout/go http://127.0.0.1:4198/
import {players,vertex} from '../../docs/lab/go63/engine.js';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [go,url='http://127.0.0.1:4198/']=process.argv.slice(2);
const game=Number(process.env.GO_SEED||1);
assert([1,2,3,4].includes(game));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true,
  args:['--disable-background-networking','--no-first-run','--disable-background-timer-throttling']});
const errors=[];
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  console.error('Browser',browser.version());
  console.log('player,seed,plies,result,simulations,moves_sha256');
  for(const id of (process.env.GO_PLAYER||'62-start,63-start,62-selected,63-selected').split(',')){
    const config=players[id],legacy=id==='62-start';
    const home=new URL('?lang=en&move=end&goSeed='+game+'&player='+id+'#go',url);
    await page.goto(home.href,{waitUntil:'domcontentloaded'});
    await page.waitForSelector(legacy?'.go-controls .save:visible':'[data-match="auto"]:text("Replay")',{timeout:300000});
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator(legacy?'.go-controls .save':'[data-match="save"]').click()]);
    const sgf=readFileSync(await download.path(),'utf8');
    const result=/RE\[([^\]]+)\]/.exec(sgf)[1];
    assert(sgf.includes('GN[Seed '+game+']'));
    const moves=[...sgf.matchAll(/;([BW])\[([a-s]{2}|)\]/g)].map(([,side,xy],i)=>{
      assert.equal(side,'BW'[i%2]);
      return xy?xy.charCodeAt(0)-97+19*(xy.charCodeAt(1)-97):361;
    });
    assert.deepEqual(moves.slice(-2),[361,361]);
    const bin=resolve(go,config.source),args=['--seed',String(game),'--visits','3072'];
    if(config.policySize)args.push('--policy',resolve(bin,'policy.bin'));
    // Supply only turns. No point coordinates enter the native player.
    const cmds=moves.map((_,i)=>'genmove '+'BW'[i%2]);
    const input=cmds.concat('final_score','stats','quit','').join('\n');
    const native=execFileSync(resolve(bin,'player'),args,{input,encoding:'utf-8'}).trim().split(/\r?\n\r?\n/);
    for(let j=0;j<moves.length;j++){
      assert.equal(native[j],'= '+vertex(moves[j]),id+' diverged at move '+(j+1));
    }
    assert.equal(native[moves.length],'= '+result);
    const [,n,trials]=native[moves.length+1].split(' ');
    assert.equal(Number(n),moves.length);
    const digest=createHash('sha256').update(JSON.stringify(moves)).digest('hex');
    console.log([id,game,moves.length,result,trials,digest].join(','));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
