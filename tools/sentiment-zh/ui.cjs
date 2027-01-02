// Run with Node, Playwright and a static HTTP server rooted at docs.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.BASE||'http://localhost:4322/';
const fixtures=[
  ['−4.1246',0,3],['+6.439',1,6],['+6',1,7],['+1.452',1,11],
  ['−7.491',0,8],['−14.763',0,9],['−0.55',2,1],['−1.5',2,0]
];
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome'});
  const errors=[];
  try{
    for(const [width,zh] of [[1366,false],[375,true]]){
      const p=await browser.newPage({viewport:{width,height:910},reducedMotion:'reduce'});
      p.on('pageerror',e=>errors.push(e.message));
      const q=s=>p.locator('.sentiment-zh '+s),click=s=>q(s).click(),read=s=>q(s).textContent();
      const finish=async()=>{await click('.rv-end');await p.waitForSelector('.sentiment-zh[data-done=true]')};
      await p.goto(base+(zh?'?lang=zh':'')+'#sentiment-zh',{waitUntil:'domcontentloaded'});
      await p.waitForSelector('.sen-example:enabled');
      await p.waitForSelector('.rv-row.on[data-pos="69"]');
      await click('.step');
      await p.waitForSelector('.rv-row.on[data-pos="107"]');
      for(const [i,[score,label,n]] of fixtures.entries()){
        if(i)await q('.sen-example').selectOption(''+i);
        await finish();
        const result=await read('.sen-outcome');
        assert.equal(result,(zh?['负面','正面','无法判断']:['Negative','Positive','Abstain'])[label]);
        assert.equal(await read('.sen-total'),score);
        assert.equal(await q('.sen-chip').count(),n+1);
        if(!i){
          await click('.sen-chip:last-child');
          assert.equal(await read('.sen-reading mark'),'满意');
          assert.equal(await q('.rv-row.on').getAttribute('data-pos'),'188');
          assert((await read('.sen-formula')).includes('−0.85'));
          await click('.sen-dict');
          assert.equal(await q('.sen-search input').inputValue(),'满意');
          await q('.sen-search input').fill('');
          assert((await read('.sen-search span')).includes('9,997'));
          await click('.sen-nav button:last-child');
          assert((await read('.sen-nav span')).startsWith('2 /'));
          await click('.sen-raw');
          assert((await read('.rv-raw pre')).includes('不满意'));
          await click('[data-version=trace]');
        }
      }
      await click('.sen-opts input');await finish();
      assert.equal(await read('.sen-outcome'),zh?'负面':'Negative');
      await q('.sen-form input').fill('<strong>很差</strong>');
      await click('.sen-form button');await finish();
      assert.equal(await read('.sen-reading'),'<strong>很差</strong>');
      assert.equal(await q('.sen-reading strong').count(),0);
      await click('.reset');await p.waitForSelector('.rv-row.on[data-pos="107"]');
      assert.equal(await q('.sen-chip').count(),0);
      assert.equal(await q('.sen-panel').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1),true);
      console.log('OK',width,zh?'zh':'en',fixtures.length,'examples, rewind, weights, abstention, custom input and reset');
      await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
