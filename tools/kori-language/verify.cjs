// Supply native.py's temporary output as the first argument. No samples are checked in.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const reference=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
(async()=>{
  const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const p=await b.newPage();
    await p.goto(new URL('lab/kori-language/stop.py',process.env.BASE||'http://127.0.0.1:4325/').href);
    const python=await p.evaluate(async()=>{
      const w=new Worker('worker.js',{type:'module'});
      window.ask=(type,payload)=>new Promise((resolve,reject)=>{
        w.onmessage=({data:d})=>d.type==='error'?reject(Error(d.why)):resolve(d);
        w.onerror=e=>reject(Error(e.message));
        w.postMessage({type,payload});
      });
      return (await ask('boot')).info.python;
    });
    const result={detector:'306b9e4463ada92012d0cd8b4dd2c09d96bce7ad',stop:'1eee18e784b768a96a762386da5f245502f4fa72',python,panels:{}};
    for(const [panel,rows] of Object.entries(reference)){
      let chars=0,correct=0,full=0,shorter=0;
      for(let i=0;i<rows.length;i+=48){
        const slice=rows.slice(i,i+48);
        const seen=await p.evaluate(async input=>(await ask('check',input)).value,slice.map(([words])=>words));
        assert.deepEqual(seen,slice.map(row=>row[2]),panel+' · '+i);
        for(const [j,[answer,n,baseline]] of seen.entries()){
          const [message,label]=slice[j];
          chars+=n;
          correct+=answer===label;
          full+=baseline===label;
          shorter+=n<Array.from(message).length;
        }
      }
      result.panels[panel]={trials:rows.length,correct,full,characters:chars,shorter,meanCharacters:+(chars/rows.length).toFixed(4),tripleMismatches:0};
      assert.deepEqual([rows.length,correct,full,result.panels[panel].meanCharacters],panel==='heldout'?[2368,2116,2212,27.5752]:[7000,6133,6348,26.0447]);
      console.log(panel,result.panels[panel]);
    }
    fs.writeFileSync(path.join(__dirname,'verified.json'),JSON.stringify(result,null,2)+'\n');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
