// Exercise the gallery controller and MuJoCo release by release. No outcome
// or target table is read from the reference experiment.
const {chromium}=require('playwright');
const {strict:assert}=require('node:assert');
const base=process.argv[2]||'http://127.0.0.1:4292/';
const first=845230;
const count=+(process.argv[3]||128);
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--disable-gpu']});
  try{
    const p=await browser.newPage();
    await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await p.goto(new URL('lab/pen/LICENSE.txt',base).href);
    const phases=[];
    console.log('factor,seed,pass,turns,reason,seconds,start_tick');
    for(const tenth of [10,6,2,9,8,7,5,4,3]){
      const vector=await p.evaluate(async factor=>{
        const {load}=await import('./index.js');
        const s=await load({zh:false,options:{jointDrag:factor}});
        window.sim=s;
        return s.mj.accelerated;
      },tenth);
      let wins=0;
      for(let seed=first;seed<first+count;seed++){
        const row=await p.evaluate(seed=>{
          const s=window.sim;
          s.reset(seed);
          for(let i=0;i<3000;i++){
            const it=s.tick();
            let event;
            do{event=it.next()}while(!event.done);
            if(event.value)break;
          }
          const reason={Pass:'ok',Dropped:'floor',Fail:'noturns'}[s.readout()[1][1]];
          if(!reason)throw Error('Unexpected result '+JSON.stringify(s.readout()));
          return [seed,Number(reason==='ok'),s.turns().toFixed(8),reason,s.data.time.toFixed(3),s.startTick()];
        },seed);
        wins+=row[1];
        if(tenth===10)phases.push(row[5]);
        else assert.equal(phases[seed-first],row[5]);
        console.log([(tenth/10).toFixed(1),...row].join(','));
      }
      await p.evaluate(()=>{window.sim.model.delete();window.sim=null});
      console.error('Chrome',vector?'fused':'scalar',tenth/10,wins,'/',count);
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
