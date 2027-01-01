// Send references to the test worker over Playwright. They never enter the site.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [, ,base,inputs,out,solver='simd']=process.argv;
const test=readFileSync(new URL('./parity.py',import.meta.url),'utf8');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
async function start(page){
  await page.goto(new URL('lab/g1-tennis/dual.json',base).href);
  await page.evaluate(async({test,scalar})=>{
    const w=new Worker(URL.createObjectURL(new Blob([`
      import {prepare} from '${new URL('core.js',location.href)}';
      let api;
      self.onmessage=async({data:{config,reference}})=>{
        try{
          if(!api){
            api=await prepare(${scalar});
            api.py.runPython(${JSON.stringify(test)});
          }
          await api.reset(config);
          if(reference){
            api.py.globals.set('reference',reference);
            const replay=JSON.parse(api.py.runPython('matched()'));
            api.py.runPython('del reference');
            self.postMessage({replay,core:api.core});
          }else self.postMessage(JSON.parse(api.py.runPython('trajectory()')));
        }catch(e){self.postMessage({error:e.stack||String(e)})}
      }`],{type:'text/javascript'})),{type:'module'});
    window.check=msg=>new Promise((resolve,reject)=>{
      w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      w.onerror=e=>reject(Error(e.message));
      w.postMessage(msg);
    });
  },{test,scalar:solver==='solver'});
}
try{
  const page=await browser.newPage();
  await start(page);
  const rows=existsSync(out)?JSON.parse(readFileSync(out,'utf8')):[];
  for(const variant of ['compact','precision','readable']){
    for(const seed of [4000,5009]){
      if(rows.find(r=>r.variant===variant&&r.seed===seed&&r.core===solver))continue;
      const config={variant,mode:seed===4000?'single':'dual',seed};
      const reference=gunzipSync(readFileSync(join(inputs,variant+'-'+seed+'.json.gz'))).toString();
      const {replay,core}=await page.evaluate(x=>window.check(x),{config,reference});
      assert.equal(core,solver);
      console.log(variant,seed,replay.actions,replay.rms,replay.peak);
      const [baseline,traced]=await (async()=>{
        const output=[];
        for(const trace of [false,true])output.push(await page.evaluate(x=>window.check(x),{config:{...config,trace}}));
        return output;
      })();
      assert.deepEqual(traced,baseline);
      const summary=traced.grade.rally_hits??traced.grade.metrics.SR;
      console.log('trace on/off',traced.st,summary,traced.digest);
      rows.push({...config,core,...replay,ticks:traced.st,summary,digest:traced.digest});
      writeFileSync(out,JSON.stringify(rows,null,2)+'\n');
    }
  }
}finally{await browser.close()}
