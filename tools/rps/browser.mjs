// Exercise the actual controls and displayed calls, with no test hook in the game.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {create,decode} from '../../docs/lab/rps/core.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4198/');
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
const errors=[],report={browser:browser.version(),locales:[]};
try{
  for(const zh of [false,true]){
    const page=await browser.newPage({viewport:{width:1366,height:910}});
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
    await page.goto(new URL(zh?'?lang=zh#rps':'#rps',base).href);
    const ui=page.locator('.bench.rps');
    await ui.locator('.rp-hand').first().waitFor({timeout:15000});
    const click=selector=>ui.locator(selector).click();
    const value=selector=>ui.locator(selector).textContent();
    const data=await ui.evaluate(el=>({
      lang:document.documentElement.lang,
      factory:el.querySelector('.rp-factory code').textContent,
      sources:[...el.querySelectorAll('.rp-source code')].map(c=>c.textContent),
      choices:[...el.querySelectorAll('[data-move]')].map(b=>b.getAttribute('aria-label'))
    }));
    assert.equal(data.lang,zh?'zh-CN':'en');
    assert.equal(data.factory,create.toString());
    assert.deepEqual(data.sources,[create.toString(),decode.toString()]);
    assert.deepEqual(data.choices,zh?['石头','布','剪刀']:['Rock','Paper','Scissors']);
    const record={lang:data.lang,viewports:[],scripts:[]};
    report.locales.push(record);
    assert.equal(await page.locator('.lab-tabs a[href="#rps"]').count(),1);
    await page.locator('.lab-note .notes').click();
    await page.locator('dialog[open]').waitFor({timeout:4000});
    const links=await page.locator('dialog[open] a').evaluateAll(items=>items.map(a=>a.href));
    for(const id of ['2137857333221003636','2137868336838889802'])
      assert.ok(links.includes('https://x.com/muto404/status/'+id));
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({state:'detached',timeout:3000});
    await click('.toggle');
    await page.keyboard.press('2');
    assert.equal(await value('.watch span'),'L2');
    assert.equal(await ui.locator('.rp-model .rp-emblem').getAttribute('data-shown'),'hidden');
    await page.keyboard.press('3');
    await page.waitForTimeout(160);
    assert.equal(await value('.watch span'),'L2');
    assert.equal(await ui.locator('.rp-human .rp-emblem').getAttribute('data-shown'),'1');
    await click('.reset');
    await click('.toggle');
    const stats=await ui.evaluate((root,zh)=>{
      const q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
      const shown=side=>q('.rp-'+side+' .rp-emblem').dataset.shown;
      const value=s=>q(s).textContent;
      const press=s=>q(s).click();
      const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify([a,b]))};
      const scores=()=>['left','right','draw'].map(x=>+value('.rp-'+x+' b'));
      const seq='120211002012102112010201112000';
      const score=[0,0,0];
      let p,byte=36,hits=0,stops=0,seals=0,checks=0;
      const calls=()=>all('.exec-list li button').map(b=>[...b.children].map(n=>n.textContent));
      const verify=(num,line)=>{
        stops++;
        eq(value('.watch span'),'L'+line);
        eq(+q('.exec-bar').dataset.cycle,num);
        eq(q('.listing .on b').textContent,String(line));
        eq(q('.exec-bar').dataset.complete,String(line===11||line===12));
        eq(scores(),score);
      };
      verify(1,1);
      eq(shown('human'),'hidden');
      eq(shown('model'),'hidden');
      eq(value('.watch output'),zh?'已锁定第 1 拳':'Round 1 locked');
      eq(value('.rp-prompt b'),'0 / 0');
      for(let i=0;i<seq.length;i++){
        const human=+seq[i],expected=i?(6-Number(seq[i-1])-Number(seq[i-2]||0))%3:null;
        eq(q('.step').disabled,true);
        press('[data-move="'+human+'"]');
        verify(i+1,2);
        eq(shown('human'),String(human));
        eq(shown('model'),'hidden');
        eq(all('[data-move]:enabled').length,0);
        eq(all('.rp-bits .selected').length,0);
        eq(value('.rp-prompt b'),hits+' / '+Math.max(0,i-1));
        press('.step');
        verify(i+1,3);
        const other=+shown('model');
        if(i)eq(other,(expected+1)%3);
        else if(![0,1,2].includes(other))throw Error('Absent opener');
        const result=(3+human-other)%3;
        if(i)eq(value('.rp-result span'),(zh?'预测 ':'Guess ')+q('[data-move="'+expected+'"]').getAttribute('aria-label'));
        press('.step');
        verify(i+1,4);
        if(i){
          const a=+seq[i-1],hi=8/a|0,lo=p/4|0;
          p=hi|lo;
          for(const l of [5,6,7,8,9]){
            press('.step');verify(i+1,l);
            const live=value('.rp-recomputed');
            eq(live,['a = '+a,'hi = '+hi,hi+' | '+lo,'p = '+p,'p = '+p+' → '+expected][l-5]);
            eq(value('.rp-bits'),byte.toString(2).padStart(8,'0'));
            eq(all('.rp-bits .selected').length,l===9?2:0);
          }
          eq(all('.rp-bits .selected').map(v=>v.textContent).join(''),expected.toString(2).padStart(2,'0'));
          byte=36+a*64;checks++;
        }
        score[[2,0,1][result]]++;
        if(expected===human)hits++;
        press('.step');
        verify(i+1,10);
        eq(value('.rp-prompt b'),hits+' / '+i);
        eq(all('.rp-track .model,.rp-track .player,.rp-track .draw').length,i+1);
        press('.step');
        verify(i+1,i===29?12:11);
        eq(shown('model'),String(other));
        eq(all('[data-move]:enabled').length,i===29?0:3);
        press('.exec-button');
        const rows=calls();
        eq(rows.map(r=>r[0]),(i?[2,3,4,5,6,7,8,9,10,i===29?12:11]:[1,2,3,4,10,11]).map(n=>'L'+n));
        if(i)eq(rows.find(r=>r[0]==='L9')[1],'tick › audit › packed  ·  tick › audit › check');
        if(i===29){
          eq(rows.at(-1)[1],'tick › finish');
          eq(q('.rp-again').hidden,false);
        }else{
          eq(rows.at(-1)[1],'tick › seal  ·  tick › seal › predict  ·  tick › seal › counter');
          eq(rows.at(-1)[2],zh?'已锁定第 '+(i+2)+' 拳':'Round '+(i+2)+' locked');
          seals++;
        }
        if(i===1){
          press('.exec-list li:nth-child(8) button');
          eq(q('.exec-list').hidden,true);
          eq(value('.watch span'),'L9');
          eq(value('.watch output'),rows[7][2]);
        }else press('.exec-button');
      }
      return {rounds:seq.length,stops,seals,checks,correct:hits};
    },zh);
    assert.equal(stats.rounds,30);assert.equal(stats.checks,29);assert.equal(stats.seals,29);
    record.manual=stats;
    await click('.rp-again');
    assert.equal(await value('.rp-prompt b'),'0 / 0');
    await click('.rp-memory');
    assert.equal(await ui.locator('.comment:visible').count(),12);
    await click('[data-mode="raw"]');
    assert.deepEqual(await ui.locator('.rp-source code:visible').allTextContents(),data.sources);
    await click('[data-mode="trace"]');
    await click('.enlarge');
    assert.equal(await ui.locator('.enlarge').getAttribute('aria-pressed'),'true');
    await page.keyboard.press('Escape');
    assert.equal(await ui.locator('.enlarge').getAttribute('aria-pressed'),'false');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/321,040/);
    await page.locator('.check-toggle').click();
    await ui.locator('.speed select').selectOption('0');
    for(const [pattern,hit] of [['120',29],['0',29],['01',0]]){
      await ui.locator('.seed select').selectOption(pattern);
      await ui.locator('.rp-again:visible').waitFor({timeout:15000});
      assert.equal(await value('.rp-prompt b'),hit+' / 29');
      record.scripts.push({pattern,hit,n:29});
    }
    await ui.locator('.seed select').selectOption('');
    await click('[data-move="1"]');
    await ui.locator('[data-move="2"]:enabled').waitFor();
    await click('[data-move="2"]');
    await ui.locator('[data-move="0"]:enabled').waitFor();
    assert.equal(await value('.rp-prompt b'),'1 / 1');
    for(const width of [1366,1040,821,820,390,320]){
      await page.setViewportSize({width,height:904});
      for(const mode of ['trace','guide','raw']){
        await click('[data-mode="'+mode+'"]');
        if(mode==='trace')assert.equal(await ui.evaluate(async root=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const area=root.querySelector('.scrollcode').getBoundingClientRect();
          const line=root.querySelector('.listing .on').getBoundingClientRect();
          return line.top>=area.top-1&&line.bottom<=area.bottom+1;
        }),true,'Active line clipped at '+width);
        const bad=await ui.evaluate(root=>{
          const q='.stage,.stage-head,.editor,.editor-head,.rp-score,.rp-result,.rp-duel,.rp-prompt,.rp-throws,.rp-throws button,.rp-memory,.tools,.watch,.rp-source,.scrollcode';
          const clipped=[...root.querySelectorAll(q)].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1);
          return clipped.map(n=>[n.className,n.clientWidth,n.scrollWidth]);
        });
        assert.deepEqual(bad,[],[data.lang,width,mode,JSON.stringify(bad)].join(' '));
      }
      assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth<=innerWidth+1),true);
      await page.locator('.check-toggle').click();
      assert.equal(await page.locator('#run-checks').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      await page.locator('.check-toggle').click();
      record.viewports.push(width);
    }
    await click('[data-mode="trace"]');
    await ui.locator('.seed select').selectOption('120');
    await page.evaluate(()=>location.hash='langid');
    await ui.waitFor({state:'detached',timeout:5000});
    await page.evaluate(()=>location.hash='rps');
    await ui.locator('[data-move="0"]:enabled').waitFor();
    await page.waitForTimeout(180);
    assert.equal(await value('.rp-prompt b'),'0 / 0');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(report,null,2));
}finally{await browser.close()}
