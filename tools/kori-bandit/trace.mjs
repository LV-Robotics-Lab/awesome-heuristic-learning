// Exercise the displayed events, including intermediate state before a prize
// and after a detected change. The native comparison is in compare.mjs.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const page=await browser.newPage();
  await page.route('**/bandit-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Bandit trace</title>'}));
  await page.goto(new URL('bandit-test',process.argv[2]||'http://127.0.0.1:4325/').href);
  console.log(await page.evaluate(async()=>{
    const {init}=await import('./lab/kori-bandit/engine.js');
    const {snapshot}=await import('./lab/kori-bandit/machine.js');
    const {guidance,stopValue}=await import('./lab/kori-bandit/guide.js');
    const t=(a,b)=>a,labels=guidance(t),engine=await init();
    const covered=new Set();
    let total=0,hits=0;
    for(let p=0;p<6;p++){
      engine.start(p,9600);
      for(let index=1;index<=20000;index++){
        const {players}=engine.seek(index);
        for(const [side,run] of players.entries()){
          const ok=(cond,key)=>{if(!cond)throw Error([p,index,side,key].join(' '))};
          total++;
          const e=run.events,n=e.map(a=>a[0]),first=snapshot(run,0),last=snapshot(run,e.length-1);
          ok(first.action===-1&&first.reward===undefined&&first.state.every(s=>s.draw===undefined),'future leak');
          ok(first.paid+run.reward===run.paid&&last.paid===run.paid,'paid');
          ok(last.state.reduce((x,s)=>x+s.pulls,0)===index,'pulls');
          ok(last.action===run.action&&last.reward===run.reward,'reward');
          ok(n[0]===-46&&n.at(-1)===-52&&n.indexOf(-49)<n.indexOf(65),'order');
          ok(last.state.every((s,i)=>s.draw===run.state[i].draw&&s.w===run.state[i].w&&s.l===run.state[i].l&&s.pulls===run.state[i].n),'readout');
          ok(last.state[run.action].draw===Math.max(...last.state.map(s=>s.draw)),'choice');
          const novel=n.some(x=>!covered.has(x));
          if(novel||index%1000===0){
            hits++;
            const reveal=n.indexOf(-49);
            for(const [op,row] of e.entries()){
              const view=snapshot(run,op);
              covered.add(row[0]);
              ok(labels.has(row[0])&&stopValue(row,t).length,'source map');
              ok((view.reward!==undefined)===(op>=reveal),'release');
              if(row[0]===56)ok(view.state[row[1]].draw===row[2],'draw');
            }
          }
        }
      }
    }
    if(covered.size!==labels.size)throw Error('Missing statements '+[...labels.keys()].filter(n=>!covered.has(n)));
    return {seed:9600,total,allPrefixChecks:hits,statements:covered.size};
  }));
}finally{await browser.close()}
