// Integration checks for the gallery, independent of the runner-level test.
// Capture the actual canvas path centers after applying the drawing matrix.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {readFile,mkdir} from 'node:fs/promises';
import {upstream} from '../../docs/lab/air-hockey/upstream.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const checkout=process.argv[2]||process.env.UPSTREAM;
if(!checkout)throw Error('Supply a pinned upstream checkout.');
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const bytes=process.env.NATIVE_REF?await readFile(process.env.NATIVE_REF):
  execFileSync(process.env.PYTHON||'python3',['-B',join(here,'native.py'),resolve(checkout)],{maxBuffer:32*1024*1024});
const ref=JSON.parse(gunzipSync(bytes));
assert.equal(ref.commit,upstream.commit);
const test=ref.trials.improved[10];
const stats={scenes:0,maxPixels:0,applied:0,auto:0,layouts:0};
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const failures=[],requests=[];
const page=await browser.newPage({viewport:{width:1376,height:1000},reducedMotion:'reduce'});
page.setDefaultTimeout(12000);
page.on('pageerror',e=>failures.push(e.stack));

// Check opt-in Python retrieval with the exact local file. Also try a
// modified response. Neither branch is allowed to run this source.
let tamper=false;
const raw='https://raw.githubusercontent.com/study-overflow/Robotics-Final-HeuristicAirhockey/'+upstream.commit+'/';
await page.route(raw+'**',async route=>{
  const f=route.request().url().slice(raw.length);
  requests.push(f);
  if(!Object.hasOwn(upstream.files,f))return route.abort();
  if(!tamper&&process.env.REMOTE_SOURCE==='1')return route.continue();
  const data=await readFile(join(checkout,f));
  await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'text/plain',
    body:tamper?Buffer.concat([data,Buffer.from('\n')]):data});
});

await page.addInitScript(()=>{
  const ctx=CanvasRenderingContext2D.prototype,geometry=new WeakMap();
  const drawImage=ctx.drawImage,arc=ctx.arc,fill=ctx.fill;
  ctx.drawImage=function(...args){
    if(this.canvas.matches('.ah-art canvas'))geometry.set(this.canvas,{marks:[],circle:null});
    return drawImage.apply(this,args);
  };
  ctx.arc=function(...args){
    const data=geometry.get(this.canvas);
    if(data){
      const [x,y,r]=args,m=this.getTransform();
      data.circle={r,x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f};
    }
    return arc.apply(this,args);
  };
  ctx.fill=function(...args){
    const data=geometry.get(this.canvas),c=data?.circle;
    if(c){
      if((this.fillStyle==='#183046'&&[37,32,24].includes(c.r))||
        (typeof this.fillStyle==='object'&&c.r===28)||(this.fillStyle==='#0b1522'&&c.r===25))
        data.marks.push(c);
      data.circle=null;
    }
    return fill.apply(this,args);
  };
  const q=s=>document.querySelector('.ah-bench '+s);
  window.readAir=()=>{
    const canvas=q('canvas'),data=geometry.get(canvas),box=canvas.getBoundingClientRect();
    const text=s=>q(s)?.textContent||'';
    return {n:parseInt(text('.elapsed')),kind:q('[data-ah=hockey]').value,seed:+q('[data-ah=hockeySeed]').value,
      w:box.width,h:box.height,marks:data.marks.map(({r,x,y})=>[r,x*box.width/canvas.width,y*box.height/canvas.height]),
      code:text('.listing .on .statement code'),result:text('.watch output'),file:text('.ah-now'),
      path:text('.exec-path'),cycle:+q('.exec-bar').dataset.cycle,
      caption:text('.ah-status'),rate:text('.ah-rate'),position:text('.ah-position'),
      measures:Array.from(q('.measure').querySelectorAll('b'),x=>x.textContent),end:q('.ah-end').disabled};
  };
});
const snap=()=>page.evaluate(()=>window.readAir());
const click=what=>page.locator('.ah-bench '+what).click();
const mode=name=>click('[data-version='+name+']');
async function shot(name){
  if(!process.env.SHOTS)return;
  await mkdir(process.env.SHOTS,{recursive:true});
  await page.locator('.ah-bench').screenshot({path:join(process.env.SHOTS,name+'.png')});
}
async function open(zh){
  const url=new URL(site.href);
  if(zh)url.searchParams.set('lang','zh');
  url.searchParams.set('hockeySeed','10');url.hash='air-hockey';
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.ah-bench .listing .statement');
  await page.locator('.ah-bench').scrollIntoViewIfNeeded();
  assert.equal(await page.getAttribute('html','lang'),zh?'zh-CN':'en');
  const controls=await page.evaluate(()=>({
    policies:document.querySelector('[data-ah=hockey]').length,
    seeds:document.querySelector('[data-ah=hockeySeed]').length,
    speed:document.querySelector('.ah-bench .speed select').value,
  }));
  assert.deepEqual(controls,{policies:3,seeds:20,speed:'0.25'});
}
function pose(scene,Q,p){
  // Reconstruct the reference joint centers from Python's joint angles,
  // never from the page's kinematics functions or screen labels.
  let x=-.50,y=0,angle=0;
  const nodes=[[x,y]];
  for(const [i,d] of [.22,.16,.10].entries()){
    angle+=Q[i];
    x+=d*Math.cos(angle);y+=d*Math.sin(angle);nodes.push([x,y]);
  }
  nodes.push(p);
  const {w,h,kind,marks,n}=scene;
  assert.deepEqual(marks.map(m=>m[0]),[37,32,24,28,25]);
  const scale=Math.min(w/1610,h/(kind==='random'?982:866));
  nodes.forEach(([u,v],i)=>{
    const [r,px,py]=marks[i];
    const err=Math.hypot(px-(w/2+(1000*u-26)*scale),py-(h/2-1000*v*scale));
    assert(err<.02,kind+' '+scene.seed+' #'+n+' object '+i+' offset '+err+' px');
    assert(px>=r*scale&&py>=r*scale&&px<=w-r*scale&&py<=h-r*scale,'cropped object '+i);
    stats.maxPixels=Math.max(err,stats.maxPixels);
  });
  stats.scenes++;
}
function frame(scene,trial){
  assert.equal(scene.cycle,scene.n);
  if(scene.n===0)return pose(scene,trial.initial.slice(0,3),trial.initial.slice(8,10));
  const f=trial.frames[scene.n-1];
  assert.equal(scene.code,'s.score+=s.reward;');
  pose(scene,f.joints,f.puck);
  const total=trial.frames.slice(0,scene.n).reduce((a,x)=>a+x.reward,0);
  assert(Math.abs(Number(scene.result)-total)<.00001);
  assert(Math.abs(Number(scene.measures[0])-total)<.00006);
  assert.equal(+scene.measures[1],f.hits);
  assert.equal(+scene.measures[2],f.walls);
  assert(Math.abs(+scene.measures[3]-f.target[2])<.00501);
  assert(Math.abs(parseFloat(scene.rate)-Math.hypot(...f.puck.slice(2)))<.00501);
  assert.equal(scene.end,f.ended||f.timeout);
}
async function layout(width,modeName){
  const broken=await page.evaluate(async()=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const out=[],bench=document.querySelector('.ah-bench');
    const rect=x=>x.getBoundingClientRect();
    const all=(host,s)=>Array.from(host.querySelectorAll(s));
    const parent=rect(bench);
    const hot=bench.querySelector('.ah-source:not([hidden]) .ah-now');
    if(hot){
      const pos=rect(hot),bar=rect(bench.querySelector('.ah-files')),edge=rect(bench.querySelector('.scrollcode'));
      if(pos.top<bar.bottom-1||pos.bottom>edge.bottom+1)out.push(['source highlight',pos.top,pos.bottom,bar.bottom,edge.bottom]);
    }
    const title=el=>el.className||el.tagName;
    for(const el of all(bench,'.stage,.editor,.ah-top,.ah-bottom,.ah-board,.ah-art,canvas,.measure,.ah-report,.ah-report table,.ah-controls,.editor-head,.tools,.watch,.ah-files')){
      if(!el.offsetHeight)continue;
      const b=rect(el);
      if(b.left<parent.left-1||b.right>parent.right+1||el.scrollWidth>el.clientWidth+2)out.push([title(el),'overflow',Math.round(b.width),el.scrollWidth]);
    }
    for(const box of all(bench,'.stage-head,.ah-controls,.ah-top,.ah-bottom,.measure,.editor-head,.tools,.ah-files')){
      const nodes=all(box,'select,button,.measure>span,.ah-status,.ah-position,.ah-forecast,.ah-cross,.ah-rate,.ah-clock,.elapsed,.program-size').filter(x=>x.offsetHeight);
      for(const [i,el] of nodes.entries()){
        const a=rect(el);
        if(a.right>rect(box).right+1||a.left<rect(box).left-1||a.bottom>rect(box).bottom+1)out.push([title(el),'bounds']);
        if(el.tagName==='BUTTON'&&el.scrollWidth>el.clientWidth+1)out.push([title(el),'clipped']);
        for(const other of nodes.slice(i+1)){
          const b=rect(other);
          if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2)
            out.push([title(el),'overlaps',title(other)]);
        }
      }
    }
    return out;
  });
  assert.deepEqual(broken,[],width+' '+modeName+' '+JSON.stringify(broken));
  stats.layouts++;
}
async function responsive(zh){
  const widths=[320,355,375,390,425,767,820,821,900,1024,1376];
  await click('.ah-launch');
  for(const tab of ['trace','raw','guide','calls']){
    await mode(tab==='calls'?'trace':tab);
    if(tab==='calls')await click('.exec-button');
    if(tab==='guide')await page.waitForSelector('.ah-report[data-ready]');
    for(const width of widths){
      await page.setViewportSize({width,height:990});
      await layout(width,tab);
      const a=await snap(),f=test.frames[46];
      pose(a,f.joints,f.puck);
      if((width===320||width===1376)&&tab!=='calls')await shot((zh?'zh':'en')+'-'+width+'-'+tab);
    }
    if(tab==='calls')await click('.exec-button');
  }
}
try{
  await open(false);
  const root=await snap();
  assert.equal(root.kind,'improved');assert.equal(root.seed,10);frame(root,test);
  const ops=await page.evaluate(()=>{
    const list=[];
    for(let i=0;i<120;i++){
      document.querySelector('.ah-bench .step').click();
      const s=window.readAir();list.push(s);
      if(s.code==='s.score+=s.reward;')break;
    }
    return list;
  });
  const first=test.frames[0],q=test.initial.slice(0,3);
  let puck=test.initial.slice(8,10),joint=0;
  for(const s of ops){
    assert.equal(s.cycle,1);assert.equal(s.n,1);
    if(s.code.startsWith('s.q[i]+=')){
      const [index,radians]=JSON.parse(s.result);
      assert.equal(index,joint++);assert(Math.abs(first.joints[index]-radians)<1e-6);
      q[index]=first.joints[index];
      assert.equal(s.path,'tick › step › servo');
    }
    if(s.code.startsWith('s.puck=add('))puck=first.puck;
    if(s.code.startsWith('const angles='))assert.equal(s.path,'tick › step › servo › inverse');
    pose(s,q,puck);stats.applied++;
  }
  assert.equal(joint,3);frame(ops.at(-1),test);
  await click('.exec-button');
  const calls=await page.locator('.exec-list li button').evaluateAll(items=>items.map(it=>({
    name:it.title,path:it.querySelector('code').textContent,value:it.querySelector('output').textContent,
  })));
  assert.deepEqual(calls.map(c=>[c.name,c.value]),ops.map(s=>[s.code,s.result]));
  assert(calls.some(c=>c.path.includes('settle › observe › forward')));
  const id=calls.findIndex(c=>c.name.startsWith('s.q[i]'));
  await page.locator('.exec-list li button').nth(id).click();
  assert.equal(await page.locator('.listing .current:visible').first().textContent(),calls[id].value);
  assert.deepEqual((await snap()).marks,ops.at(-1).marks);
  await click('.ah-touch');
  const hit=await snap(),prev=test.frames[30];
  assert.equal(hit.n,32);assert.equal(hit.result,'true');assert(hit.code.startsWith('const touch='));
  pose(hit,test.frames[31].joints,prev.puck.slice(0,2).map((v,i)=>v+prev.puck[2+i]*.993/30));
  await click('.ah-frame');frame(await snap(),test);
  await click('.ah-frame');assert.equal((await snap()).n,33);frame(await snap(),test);
  await click('.ah-launch');
  const launch=await snap();
  assert.equal(launch.n,47);assert.equal(launch.rate,'6.00 m/s');
  assert.equal(launch.path,'tick › step › impact');
  assert.equal(launch.code,'s.velocity=mul(direction(s.axis),s.power);');
  pose(launch,test.frames[46].joints,test.frames[46].puck);
  await mode('raw');
  assert((await snap()).file.includes(launch.code));
  await click('.step');
  const step=await snap();
  assert(step.file.includes('s.entered=!s.touching;')&&step.result==='true');
  assert.deepEqual(launch.marks,step.marks);
  assert.equal(requests.length,0);
  const select=page.locator('.ah-files select');
  for(const file of ['policies/air_hockey.py','air_hockey_env.py']){
    await select.selectOption(file);
    await page.waitForSelector('.ah-row');
    assert.equal(await page.locator('.ah-files span').textContent(),'Python · verified');
    const actual=await page.locator('.ah-row').evaluateAll(rows=>rows.map(s=>s.textContent.replace(/\u200b/g,'')).join('\n'));
    assert.equal(actual,await readFile(join(checkout,'hl_benchmark',file),'utf8'));
  }
  tamper=true;
  await select.selectOption('evaluate.py');
  await page.waitForSelector('.ah-info:text("Could not verify")');
  assert.equal(await page.locator('.ah-row').count(),0);
  assert.equal(requests.length,3);
  tamper=false;
  await select.selectOption('kernel.js');await mode('trace');
  await click('.ah-end');frame(await snap(),test);
  assert.equal((await snap()).n,53);
  await click('.reset');frame(await snap(),test);
  await page.locator('.ah-bench').scrollIntoViewIfNeeded();
  const auto=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const snapshots=[],start=performance.now(),toggle=document.querySelector('.ah-bench .toggle');
    let halted=0,back=false;
    toggle.click();
    function inspect(time){
      if(time-start>16000){reject(Error('Autoplay timeout'));return}
      const s=window.readAir();
      if(s.n!==snapshots.at(-1)?.n)snapshots.push(s);
      if(s.n===6&&!halted){halted=time;toggle.click()}
      if(halted&&!back){
        if(s.n!==6||JSON.stringify(s.marks)!==JSON.stringify(snapshots[6].marks)){reject(Error('Pause drift'));return}
        if(time-halted>220){back=true;toggle.click()}
      }
      if(s.end&&back)resolve(snapshots);else requestAnimationFrame(inspect);
    }
    requestAnimationFrame(inspect);
  }));
  assert.equal(auto.length,54);
  for(const [i,s] of auto.entries()){assert.equal(s.n,i);frame(s,test)}
  stats.auto=auto.length-1;
  await click('.reset');
  await page.locator('.speed select').selectOption('trace');
  await click('.toggle');
  await page.waitForFunction(()=>window.readAir().code.includes('s.input.slice'));
  await click('.toggle');
  const held=await snap();
  assert.equal(held.n,1);
  assert.equal(held.path,'tick › improved');
  pose(held,test.initial.slice(0,3),test.initial.slice(8,10));
  await page.locator('.speed select').selectOption('0.25');
  console.log('Pause, playback, joints and source OK',stats);
  await responsive(false);
  await mode('guide');await page.waitForSelector('.ah-report[data-ready]');
  const tables=await page.locator('.ah-report table').evaluateAll(list=>list.map(table=>
    Array.from(table.tBodies[0].rows,r=>Array.from(r.cells,c=>c.textContent))));
  for(const [i,k] of ['improved','initial','random'].entries()){
    const native=ref.trials[k][10],f=native.frames.at(-1);
    assert.deepEqual(tables[0][i].slice(1),[f.goals?'Yes':'No',String(f.hits),String(native.frames.length),native.score.toFixed(4)]);
    assert.deepEqual(tables[1][i].slice(1),[ref.aggregate[k].goals+' / 20',ref.aggregate[k].mean.toFixed(4)]);
  }
  await mode('trace');
  for(const kind of ['improved','initial','random']){
    const finals=await page.evaluate(kind=>{
      const q=name=>document.querySelector('.ah-bench '+name),output=[];
      const policy=q('[data-ah=hockey]'),seed=q('[data-ah=hockeySeed]');
      policy.value=kind;
      for(let i=0;i<20;i++){
        seed.value=String(i);
        seed.dispatchEvent(new Event('change'));
        const boot=window.readAir();
        q('.ah-end').click();
        output.push([boot,window.readAir()]);
      }
      return output;
    },kind);
    for(const [index,[boot,last]] of finals.entries()){
      const trial=ref.trials[kind][index];
      assert.equal(boot.n,0);assert.equal(boot.seed,index);assert.equal(last.kind,kind);
      assert.equal(last.n,trial.frames.length);assert(last.end);
      frame(boot,trial);frame(last,trial);
    }
  }
  assert.equal(await page.locator('.ah-launch').isVisible(),false);
  await click('.ah-touch');
  assert.equal((await snap()).seed,19);
  await page.locator('[data-ah=hockeySeed]').selectOption('10');
  await click('.ah-touch');
  const missed=await snap();assert.equal(missed.n,500);frame(missed,ref.trials.random[10]);
  await click('.exec-button');
  const call=await page.locator('.exec-list').innerText();assert(call.includes('uniform ×3'));
  await click('.exec-button');
  await open(true);
  await responsive(true);
  const cn=await snap();assert.equal(cn.caption,'发射');
  await click('.enlarge');await layout(1376,'expanded');await click('.enlarge');
  await page.locator('[data-ah=hockey]').selectOption('initial');
  await page.locator('[data-ah=hockeySeed]').selectOption('17');
  await click('.ah-end');
  const x=await snap();
  assert.equal(x.caption,'时间到');frame(x,ref.trials.initial[17]);
  assert.equal(new URL(page.url()).searchParams.get('lang'),'zh');
  assert.equal(new URL(page.url()).searchParams.get('hockey'),'initial');
  assert.equal(new URL(page.url()).searchParams.get('hockeySeed'),'17');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('.ah-bench .listing .statement');
  const fresh=await snap();
  assert.equal(fresh.n,0);assert.equal(fresh.kind,'initial');assert.equal(fresh.seed,17);
  assert.deepEqual(failures,[]);
  console.log('Integration passed',JSON.stringify(stats));
}finally{
  if(failures.length)console.error(failures);
  await browser.close();
}
