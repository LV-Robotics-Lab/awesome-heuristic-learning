// Optional live application check. Runs after Python exits, one tab at a time.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');

export async function chromeCheck(root,expected,source,modes,file,model){
  const host=new URL(root),mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const disk=process.env.CHROME||(existsSync(mac)?mac:undefined);
  const browser=await chromium.launch({headless:true,executablePath:disk,args:[
    '--disable-default-apps','--disable-sync','--disable-extensions',
    '--disable-background-networking','--disable-component-update','--disable-gpu'
  ]});
  try{
    const p=await browser.newPage({viewport:{width:1350,height:900},reducedMotion:'reduce'});
    const errors=[],remote=[];
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{
      if(r.url().includes('nir_v2_showcase.json')&&r.ok())remote.push(r.status());
    });
    const scope='.evolved-nir';
    const rootLine=()=>p.locator(scope).getAttribute('data-nir-line');
    const s=sel=>p.locator(scope+' '+sel);
    const once=async(extra='')=>{
      const url=new URL(extra+'#evolved-nir',host);
      await p.goto(url.href,{waitUntil:'domcontentloaded'});
      // Navigating to the same page with a different query reloads the worker.
      await p.waitForSelector(scope+'[data-ready="true"]');
    };
    const stop=async line=>{
      await p.waitForSelector(scope+'[data-nir-line="'+line+'"]');
      assert.equal(await s('.rv-row.on').getAttribute('data-pos'),String(line));
    };
    const snapshot=async tag=>{
      if(process.env.CAPTURE)await p.locator(scope).screenshot({path:process.env.CAPTURE+'/'+tag+'.png',animations:'disabled'});
    };
    const finish=async()=>{
      await s('.rv-end').click();
      await p.waitForSelector(scope+'[data-done="true"]');
      await stop(205);
    };
    async function noOverflow(){
      const layout=await p.locator(scope).evaluate(bench=>{
        const bad=[];
        for(const el of bench.querySelectorAll('.nr-stage,.nr-wave,.nr-metrics,.nr-track,.nr-pointer,.nr-signal,.nr-holdout,.nr-nav,.nr-rows,.nr-parameters,.nr-tabs,.stage-head')){
          if(!el.offsetWidth)continue;
          if(el.scrollWidth>el.clientWidth+2)bad.push([el.className,el.clientWidth,el.scrollWidth]);
          if(el.matches('.nr-wave,.nr-tabs')&&el.scrollHeight>el.clientHeight+2)bad.push([el.className,el.clientHeight,el.scrollHeight]);
        }
        const inBox=sel=>bench.querySelector(sel).getBoundingClientRect();
        if(inBox('.stage-head').bottom>inBox('.rv-main').top+.5)bad.push(['head overlaps body']);
        if(inBox('.nr-tabs').bottom>inBox('.measure').top)bad.push(['tabs overlap slider']);
        if(document.documentElement.scrollWidth>window.innerWidth+2)bad.push(['page']);
        return bad;
      });
      assert.deepEqual(layout,[]);
    }
    await once();
    await noOverflow();
    assert.equal(await s('.nr-sample').inputValue(),'69');
    assert.equal(await s('.nr-pred').textContent(),'—');
    await s('.step').click();await stop(229);
    assert.equal(await s('.nr-input').textContent(),source.datasets.tecator.holdout_X[12][50].toFixed(5));
    await s('.toggle').click();
    await p.waitForFunction(()=>+document.querySelector('.evolved-nir').dataset.cursor>=3);
    await s('.toggle').click();
    const at=await rootLine();await p.waitForTimeout(310);assert.equal(await rootLine(),at);
    await s('.step').click();await p.waitForFunction(pos=>document.querySelector('.evolved-nir').dataset.nirLine!==pos,at);
    await finish();
    assert.equal(await s('.nr-pred').textContent(),'7.635');
    await s('.rv-prev').click();await stop(204);
    await s('.exec-button').click();
    const history=s('.exec-list li');
    assert.equal(await history.count(),39);
    const list=await history.allTextContents();
    assert.ok(list.some(x=>x.includes('predictSpectrum › evaluate › view › rows')));
    await history.nth(3).locator('button').click();await stop(83);
    assert.equal(await s('.nr-pred').textContent(),'—');
    await s('[data-version=guide]').click();
    assert.match(await s('.rv-guide .rv-hot h4').textContent(),/^L83\b/);
    await s('[data-version=raw]').click();
    assert.equal(await s('.rv-hot.rv-srcrow i').textContent(),'83');
    await s('.rv-raw select').selectOption('best_candidate.py');
    assert.match(await s('.rv-raw pre').textContent(),/def predict\(X_test, state\)/);
    await s('[data-version=trace]').click();await finish();
    await snapshot('default');
    await s('.nr-test').selectOption('mask');await finish();
    assert.equal(await s('.nr-pred').textContent(),'43.587');
    assert.equal(await p.locator(scope).getAttribute('data-nir-branch'),'noisy_2');
    await s('.nr-verdict').click();await p.waitForSelector('.nr-holdout td[data-rmsep]');
    const holds=await s('.nr-holdout tr[data-key]').evaluateAll(rows=>rows.map(row=>[row.dataset.key,+row.cells[1].dataset.rmsep]));
    for(const [key,rmsep] of holds){
      const y=source.datasets.tecator.holdout_y[key];
      const test=expected['tecator.'+key].mask;
      assert.ok(Math.abs(rmsep-Math.sqrt(test.reduce((sum,[v],i)=>sum+(v-y[i])**2,0)/y.length))<1e-9);
    }
    assert.match(await s('.nr-reasons').textContent(),/KILL.*43.56%.*27.62%/);
    await s('[data-pane=parameters]').click();
    assert.equal(await s('.nr-coef').textContent(),'[0] = '+model.m[0]);
    await s('.nr-offset').fill('50');
    assert.equal(await s('.nr-coef').textContent(),'[50] = '+model.m[50]);
    await s('.nr-array').selectOption({label:'clean[0].V · 94×30'});
    await s('.nr-offset').fill('120');
    assert.equal(await s('.nr-coef').textContent(),'[4, 0] = '+model.clean[0].V[120]);
    await s('[data-pane=wave]').click();
    const graph=s('.nr-figure canvas');
    await graph.focus();await graph.press('ArrowRight');
    assert.equal(await graph.getAttribute('aria-valuenow'),'51');
    await s('.nr-impulse').click();await finish();
    assert.equal(await s('.nr-test').inputValue(),'spike');
    assert.ok(Math.abs((+await s('.nr-input').textContent())-(+await s('.nr-original').textContent())-.2)<1e-5);
    await s('.reset').click();
    assert.equal(await s('.nr-pred').textContent(),'—');
    assert.equal(await rootLine(),'');
    await s('.nr-test').selectOption('shift');await finish();
    assert.equal(await p.locator(scope).getAttribute('data-nir-branch'),'slipped');
    for(const [mode,regime] of [['mild','noisy_1'],['noise','noisy_2']]){
      await s('.nr-test').selectOption(mode);await finish();
      assert.equal(await p.locator(scope).getAttribute('data-nir-branch'),regime);
    }
    assert.equal(remote.length,0);
    await s('.nr-dataset').selectOption('diesel');
    await p.waitForFunction(()=>document.querySelector('.nr-offline').hidden||
      document.querySelector('.nr-offline p').textContent.includes('Could not verify'),null,{timeout:22000});
    const byUrl=await s('.nr-offline').isHidden();
    if(!byUrl){
      await s('.nr-file').setInputFiles({name:'nir_v2_showcase.json',mimeType:'application/json',buffer:file});
      await p.waitForFunction(()=>document.querySelector('.nr-offline').hidden);
    }
    assert.equal(await s('.nr-dataset').inputValue(),'diesel');
    await s('.nr-test').selectOption('clean');
    await s('.nr-target').selectOption('bp50');
    await s('.nr-sample').selectOption('138');await finish();
    assert.equal(await s('.nr-pred').textContent(),expected['diesel.bp50'].clean[5][0].toFixed(3));
    const widths=[1360,901,830,820,515,390,320];
    for(const width of widths){
      await p.setViewportSize({width,height:900});
      await p.waitForTimeout(80);
      await noOverflow();
    }
    // Re-evaluate every traced sample in the browser in separate small runs.
    // Fitted arrays come from the deployed site and have to match every digest.
    const input=Buffer.from(file).toString('base64');
    const results=await p.evaluate(async source=>{
      const lab='lab/evolved-nir/';
      const {init,runSteps,options,modes}=await import('./'+lab+'engine.js');
      const {createBundleFromBuffers,applyPerturbation,predictSpectrum}=await import('./'+lab+'nirEngine.js');
      const {hashes}=await import('./'+lab+'manifest.js');
      const {verified}=await import('./lab/upstream.js');
      for(const name of ['stepping.js','nirEngine.js','best_candidate.py.txt']){
        const bytes=await(await fetch('./'+lab+name)).arrayBuffer();
        await verified(bytes,hashes[name]);
      }
      const driver=await init(new AbortController().signal);
      const input=Uint8Array.from(atob(source),c=>c.charCodeAt(0));
      const reply=await driver.check({kind:'diesel',id:1,blob:input.buffer});
      if(reply.error)throw Error(reply.error);
      const datasets=driver.info.datasets;
      datasets.diesel=reply.data;
      const bundle=createBundleFromBuffers(driver.info,driver.info.bytes);
      let count=0,stops=0;
      const byKey={},byRoute={};
      for(const [dataset,set] of Object.entries(datasets)){
        if(set.python_holdout_preds)throw Error('Archived predictions in engine inputs');
        for(const target of set.targets){
          const key=dataset+'.'+target,channel=Math.floor(set.wavelengths_nm.length/2);
          const results=byKey[key]={};
          for(const mode of modes){
            const opts=options(bundle,dataset,target,mode,channel);
            results[mode]=[];
            for(const [i,x] of set.holdout_X.entries()){
              const config={dataset,target,mode,channel,i};
              const perturbed=applyPerturbation(x,{...opts,seed:7+i}).perturbed;
              const direct=predictSpectrum(bundle,dataset,target,perturbed);
              const events=[...runSteps(bundle,config)],end=events.at(-1);
              if(!end.last||end.state.pred!==direct.pred||end.state.regime!==direct.regime||
                 end.state.curve.some((y,j)=>y!==direct.correctedSpectrum[j])||
                 end.state.x.some((y,j)=>y!==direct.despikedSpectrum[j])||
                 events[0].state.x.some((y,j)=>y!==perturbed[j]))
                throw Error('Branch or output mismatch '+JSON.stringify(config));
              results[mode].push([direct.pred,direct.regime]);
              byRoute[direct.regime]=(byRoute[direct.regime]||0)+1;
              count++;stops+=events.length;
            }
          }
        }
      }
      return {count,stops,byKey,byRoute};
    },input);
    let max=0;
    for(const [key,tests] of Object.entries(results.byKey)){
      for(const mode of modes)for(const [i,[v,route]] of tests[mode].entries()){
        const row=expected[key][mode][i];max=Math.max(max,Math.abs(v-row[0]));
        assert.equal(route,row[1]);
      }
    }
    assert.ok(max<1e-6);
    assert.equal(results.count,1422);
    // Explicitly test offline hash rejection and the local-file recovery path.
    await p.route(/https:\/\/(raw\.githubusercontent\.com|ranxxxyu\.github\.io)\/.*nir_v2_showcase\.json/,route=>route.abort());
    await once('?lang=zh&nir=diesel&nirTarget=d4052&nirTest=mask&sample=138');
    await p.waitForFunction(()=>document.querySelector('.nr-offline p')?.textContent.includes('未能核验'));
    const invalid=Buffer.from(file);invalid[0]^=1;
    await s('.nr-file').setInputFiles({name:'nir_v2_showcase.json',mimeType:'application/json',buffer:invalid});
    await p.waitForFunction(()=>document.querySelector('.nr-offline p')?.textContent.includes('未能核验'));
    assert.equal(await s('.nr-offline').isVisible(),true);
    await s('.nr-file').setInputFiles({name:'nir_v2_showcase.json',mimeType:'application/json',buffer:file});
    await p.waitForFunction(()=>document.querySelector('.nr-offline').hidden);
    await finish();
    assert.equal(await s('.nr-target').inputValue(),'d4052');
    assert.equal(await s('.nr-pred').textContent(),'0.845703');
    await noOverflow();await snapshot('mobile');
    await s('.nr-verdict').click();await p.waitForSelector('.nr-holdout td[data-rmsep]');
    await noOverflow();await s('[data-pane=parameters]').click();await noOverflow();
    await s('[data-pane=wave]').click();
    await s('.enlarge').click();await noOverflow();await p.keyboard.press('Escape');
    assert.deepEqual(errors,[]);
    return {
      version:browser.version(),n:results.count,stops:results.stops,routes:results.byRoute,
      comparedWithOriginalJS:{maxAbsPrediction:0,correctedSpectraIdentical:true,branchMismatch:0},
      maxAbsBrowserVsNode:max,rawDieselRequested:byUrl,
      localFileCheck:['wrong-hash rejected','accepted original bytes'],widths,
      inputHash:createHash('sha256').update(file).digest('hex')
    };
  }finally{await browser.close()}
}
