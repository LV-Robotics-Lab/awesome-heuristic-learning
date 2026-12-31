// node browser.cjs http://127.0.0.1:4292/ browser.csv [limit]
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const [, ,site,output,limit='2000']=process.argv;
const fields='seed group policy ok reason time x y peak_offset tilt J1 J2 J3 t1 t2 t3 release1 release2 release3 cycles'.split(' ');
async function run(){
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage();
    await page.goto(new URL('lab/go2/go2.xml',site).href);
    const cases=[];
    for(let i=0;i<500;i++)for(const g of ['course','unitree','stock','stress'])cases.push([g,90031000+i]);
    if(!fs.existsSync(output))fs.writeFileSync(output,fields.join(',')+'\n');
    const rows=fs.readFileSync(output,'utf8').trim().split('\n');
    assert.equal(rows.shift(),fields.join(','));
    const done=new Set(rows.map(l=>l.split(',').slice(0,2).reverse().join(':')));
    const wanted=cases.slice(0,+limit).filter(pair=>!done.has(pair.join(':')));
    console.log(browser.version(),wanted.length,'remaining');
    await page.exposeFunction('appendResult',r=>{
      for(const name of fields)assert.ok(typeof r[name]==='string'||Number.isFinite(r[name]),name);
      fs.appendFileSync(output,fields.map(k=>r[k]).join(',')+'\n');
      done.add(r.group+':'+r.seed);
      if(!r.ok||done.size%50===0)console.log(done.size,r.group,r.seed,r.reason,r.time);
    });
    await page.evaluate(async items=>{
      const worker=new Worker(new URL('hits/worker.js',location.href),{type:'module'});
      const request=opts=>new Promise((yes,no)=>{
        worker.onmessage=({data})=>data.error?no(Error(data.stack)):yes(data.state);
        worker.onerror=e=>no(Error(e.message));
        worker.postMessage(opts);
      });
      for(const [group,seed] of items){
        const a=await request({type:'reset',group,seed,validate:true});
        if(a.k||a.rows.length)throw Error('stale state');
        const s=await request({type:'advance',n:6250});
        if(!s.done||s.k!==Math.round(s.report.time*500)||s.rows[0]!==83||s.rows.at(-7)!==84)
          throw Error('incomplete trial');
        await window.appendResult({...s.report,cycles:s.k});
      }
      worker.terminate();
    },wanted);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
