// Run against tools/preview.mjs. Scores stay in Node and never enter the browser.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');

(async()=>{
  const [root,base='http://127.0.0.1:4325/',kind='auto']=process.argv.slice(2);
  const read=f=>fs.readFileSync(join(root,f),'utf8').trim();
  const host=read('native.jsonl').split('\n').map(s=>JSON.parse(s));
  const releases=JSON.parse(read('releases.json')),plans=JSON.parse(read('commands.json'));
  assert.equal(host.length,320);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true});
  try{
    const page=await browser.newPage(),all=[];
    await page.goto(base+'lab/pen/pearl/inputs.json');
    const file=join(root,kind+'-rollouts.jsonl');
    fs.writeFileSync(file,'');
    for(const src of ['demo','self'])for(const arm of ['phi','base','box','ordinary','withdraw'])for(const wide of [true,false]){
      const rows=await page.evaluate(async({src,arm,wide,scalar})=>{
        const mod=await import('./index.js');
        const {encode}=await import('./options.js');
        const grip=encode({src,arm,wide});
        const scene=await mod.load({options:{grip},accelerate:!scalar,signal:new AbortController().signal});
        const rows=[];
        for(let seed=73103000;seed<73103016;seed++){
          scene.reset(seed);
          for(let i=0;i<3000;i++){
            const call=scene.tick();
            let r;
            do{r=call.next()}while(!r.done);
            if(r.value)break;
          }
          const {eye,plan,passed,turns,touched,count,floorAt}=scene.sample();
          const commands=Float64Array.from([...plan.intro,...plan.loop].flat());
          const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',commands)),b=>b.toString(16).padStart(2,'0')).join('');
          rows.push({src,arm,thick:wide,seed,eye,shift:plan.shift,sha256,passed,turns,count,touched,floorAt,accelerated:scene.mj.accelerated});
        }
        scene.model.delete();
        return rows;
      },{src,arm,wide,scalar:kind==='scalar'});
      for(const r of rows){
        const n=host.find(z=>z.src===src&&z.arm===arm&&z.thick===wide&&z.seed===r.seed);
        const ref=releases.find(z=>z.seed===r.seed).eye;
        r.eyeError=Math.max(...ref.map((v,i)=>Math.abs(v-r.eye[i])));
        assert.ok(r.eyeError<2e-14);
        const plan=plans[r.seed+'/'+src+'/'+arm];
        assert.equal(r.sha256,plan.sha256);
        r.frames=plan.intro+plan.loop;
        r.nativePass=n.nativePass;r.nativeTurns=n.nativeTurns;
        r.sourcePass=n.passed;r.sourceTurns=n.turns;
        fs.appendFileSync(file,JSON.stringify(r)+'\n');
        all.push(r);
      }
      console.log(src,arm,wide,all.length,'pass',rows.filter(z=>z.passed).length,'diff',rows.filter(z=>z.passed!==z.nativePass).map(z=>z.seed));
    }
    fs.writeFileSync(join(root,kind+'-meta.json'),JSON.stringify({browser:browser.version(),accelerated:all[0].accelerated}));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
