// Start tools/preview.mjs and pass the base URL followed by a directory.
const {chromium}=require('playwright');
const {mkdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const [site,out]=process.argv.slice(2);
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e));
    await page.goto(new URL('lab/skydio/model/scene.xml',site).href);
    const report=await page.evaluate(async path=>{
      const {build,total}=await import(path);
      const t=await build(new AbortController().signal);
      const data={};
      try{
        for(const height of [10,30,100]){
          t.reset(height);
          const rows=[];
          const branches={9:0,11:0,13:0};
          for(let i=0;i<total;i++){
            t.tick();
            const {k,prior:a,now:b,ops}=t.snapshot();
            if(k!==i+1||ops.length!==13||ops.at(-1).line!==17)throw Error('tick '+i);
            const phase=i%300;
            const expected=phase>=40&&phase<55?9:phase>=55&&phase<80?11:13;
            if(ops[8].line!==expected||ops[8].phase!==phase)throw Error('wrong phase');
            branches[expected]++;
            if(b.force.some((x,j)=>x!==Math.max(0,Math.min(13,b.cmd[j]))))throw Error('motor limits');
            rows.push(a.time,...a.q,...a.v,...b.cmd,...b.force,...b.q,...b.v,b.turns,b.contacts-a.contacts);
          }
          const {cycles}=t.snapshot();
          for(const i of [39,40,54,55,79,80,300,600,900,1199]){
            t.seek(i);
            const original=t.snapshot();
            if(original.k!==i)throw Error('seek');
            for(let op=1;op<=13;op++){
              t.line();const s=t.snapshot();
              if(s.ops.length!==op||s.k!==i+Number(op===13))throw Error('line');
              if(op!==13&&s.now.q.some((x,k)=>x!==original.now.q[k]))throw Error('early motion');
              if(op===13&&s.now.q.some((x,k)=>x!==rows[i*37+22+k]))throw Error('step mismatch');
            }
          }
          data[height]={rows,branches,cycles};
        }
      }finally{t.destroy()}
      return data;
    },new URL('lab/skydio/trial.js',site).href);
    mkdirSync(out,{recursive:true});
    for(const [height,trial] of Object.entries(report)){
      const {rows,cycles,branches}=trial;
      assert.deepEqual(branches,{9:60,11:100,13:1040});
      assert.equal(rows.length,37*1200);
      assert(rows.every(Number.isFinite));
      assert(cycles.every((x,i)=>!x.contacts&&Math.abs(1-x.z)<.05&&Math.abs(i+1-x.turns)<.02&&x.tilt<5));
      const buffer=Buffer.alloc(rows.length*8);
      rows.forEach((x,i)=>buffer.writeDoubleLE(x,8*i));
      writeFileSync(join(out,'flight-'+height+'.f64'),buffer);
      delete trial.rows;
      console.log(height,cycles.at(-1).turns);
    }
    writeFileSync(join(out,'browser.json'),JSON.stringify({browser:browser.version(),runs:report},null,2)+'\n');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
