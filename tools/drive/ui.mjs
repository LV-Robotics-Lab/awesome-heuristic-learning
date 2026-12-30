// Inspect the actual gallery UI independently of the runner test. Canvas
// commands are observed after transformation, never altered or fed back.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {readFile,mkdir} from 'node:fs/promises';
import {release} from '../../docs/lab/drive/source.js';
import {upstream} from '../../docs/lab/drive/engine.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const [refs,checkout]=process.argv.slice(2);
if(!refs||!checkout)throw Error('Pass the native reference directory and pinned checkout.');
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const data={};
for(const seed of [2,1001,1052]){
  const buf=gunzipSync(await readFile(join(refs,seed+'.gz')));
  const cut=buf.indexOf(10),m=JSON.parse(buf.subarray(0,cut)),raw=buf.subarray(cut+1);
  const actions=(m.steps+1)*192,samples=actions+m.steps*84;
  const sum=[0];
  for(let t=0;t<m.steps;t++)sum.push(sum.at(-1)+raw.readDoubleLE(actions+t*84+76));
  data[seed]={...m,sum,
    pose:t=>Array.from({length:48},(_,i)=>raw.readFloatLE(t*192+i*4)),
    command:t=>Array.from({length:3},(_,i)=>raw.readFloatLE(actions+t*84+i*4)),
    memory:t=>Array.from({length:4},(_,i)=>raw.readDoubleLE(actions+t*84+12+i*8)),
    green:t=>Array.from(raw.subarray(samples+t*912,samples+(t+1)*912))};
}
const stats={scenes:0,maxPixels:0,green:0,layouts:0,auto:0};
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const failures=[],requests=[];
const page=await browser.newPage({viewport:{width:1376,height:990},reducedMotion:'reduce'});
page.setDefaultTimeout(12000);
page.on('pageerror',e=>failures.push(e.stack));
let tamper=false;
const rawUrl='https://raw.githubusercontent.com/'+upstream+'/'+release.commit+'/';
await page.route(rawUrl+'**',async route=>{
  const f=route.request().url().slice(rawUrl.length);
  requests.push(f);
  if(!Object.hasOwn(release.files,f))return route.abort();
  if(!tamper&&process.env.REMOTE_SOURCE==='1')return route.continue();
  const data=await readFile(join(checkout,f));
  await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'text/plain',
    body:tamper?Buffer.concat([data,Buffer.from('\n')]):data});
});

await page.addInitScript(()=>{
  const ctx=CanvasRenderingContext2D.prototype,storage=new WeakMap();
  function stats(canvas){
    if(!storage.has(canvas))storage.set(canvas,{
      road:canvas.matches('.dr-road canvas'),eye:canvas.matches('.dr-field canvas'),wheels:[],green:[],sample:null});
    return storage.get(canvas);
  }
  const fillRect=ctx.fillRect,roundRect=ctx.roundRect,arc=ctx.arc;
  ctx.fillRect=function(x,y,w,h){
    const a=stats(this.canvas);
    if(a.road&&x===0&&y===0){a.wheels=[];a.sample=null}
    if(a.eye&&x===0&&Math.abs(y-this.canvas.clientHeight*18/19)<1e-5&&Math.abs(w-this.canvas.clientWidth/48-.4)<1e-5)a.green=[];
    if(a.eye&&a.green.length<912)a.green.push(parseInt(this.fillStyle.slice(3,5),16));
    return fillRect.call(this,x,y,w,h);
  };
  ctx.roundRect=function(...args){
    const a=stats(this.canvas);
    if(a.road&&args[2]===.56&&args[3]===1.08){
      const {a:k,b,e,f}=this.getTransform();
      a.wheels.push([e,f,k,b]);
    }
    return roundRect.apply(this,args);
  };
  ctx.arc=function(...args){
    const a=stats(this.canvas);
    if(a.road&&args[2]===.36){
      const {a:k,b,c,d,e,f}=this.getTransform(),[x,y]=args;
      a.sample=[k*x+c*y+e,b*x+d*y+f];
    }
    return arc.apply(this,args);
  };
  const q=s=>document.querySelector('.dr-bench '+s);
  window.readDrive=()=>{
    const canvas=q('.dr-road canvas'),eye=q('.dr-field canvas'),road=stats(canvas);
    const text=s=>q(s)?.textContent||'';
    const sx=canvas.clientWidth/canvas.width,sy=canvas.clientHeight/canvas.height;
    return {n:parseInt(text('.elapsed')),seed:+q('[data-dr=track]').value,frame:+eye.dataset.frame,
      w:canvas.clientWidth,h:canvas.clientHeight,pose:canvas.dataset.pose.split(',').map(Number),
      green:stats(eye).green.slice(),marker:road.sample?[road.sample[0]*sx,road.sample[1]*sy]:null,
      wheels:road.wheels.map(([x,y,k,b])=>[x*sx,y*sy,k*sx,b*sy]),
      code:text('.listing .on .statement code'),result:text('.watch output'),file:text('.dr-now'),
      path:text('.exec-path'),cycle:+q('.exec-bar').dataset.cycle,finished:q('.exec-bar').dataset.complete==='true',
      band:text('.dr-path'),mean:text('.dr-mean'),phase:text('.dr-phase span'),count:+eye.dataset.count,
      cmd:Array.from(q('.dr-command').querySelectorAll('.dr-bar b'),e=>+e.textContent),
      measures:Array.from(q('.measure').querySelectorAll('b'),x=>x.textContent),end:q('.dr-end').disabled};
  };
});
const snap=()=>page.evaluate(()=>window.readDrive());
const click=what=>page.locator('.dr-bench '+what).click();
const mode=name=>click('[data-version='+name+']');
async function shot(name){
  if(!process.env.SHOTS)return;
  await mkdir(process.env.SHOTS,{recursive:true});
  await page.locator('.dr-bench').screenshot({path:join(process.env.SHOTS,name+'.png')});
}
async function open(zh){
  const url=new URL(site.href);
  if(zh)url.searchParams.set('lang','zh');
  url.searchParams.set('track','2');url.hash='drive';
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.dr-bench .listing .statement');
  await page.locator('.dr-bench').scrollIntoViewIfNeeded();
  assert.equal(await page.getAttribute('html','lang'),zh?'zh-CN':'en');
  const controls=await page.evaluate(()=>({
    sets:document.querySelector('[data-dr=set]').length,
    seeds:document.querySelector('[data-dr=track]').length,
    speed:document.querySelector('.dr-bench .speed select').value,
  }));
  assert.deepEqual(controls,{sets:2,seeds:16,speed:'1'});
}
function point(x,y,u,v){
  const err=Math.hypot(x-u,y-v);
  assert(err<.02,JSON.stringify({x,y,u,v,err}));
  stats.maxPixels=Math.max(stats.maxPixels,err);
}
function pose(scene,index,frame=Math.max(0,scene.n-1),mark=null){
  const {w,h,seed}=scene;
  const native=data[seed],v=native.pose(index),[x,y,a]=v;
  assert.equal(scene.frame,frame);
  assert.deepEqual(scene.pose,[x,y,a]);
  assert.equal(scene.wheels.length,4);
  const k=Math.min(w/42,h/42);
  for(let i=0;i<4;i++){
    const p=6+10*i,dx=v[p]-x,dy=v[p+1]-y,da=v[p+2]-a;
    const [px,py,u,z]=scene.wheels[i];
    point(px,py,w/2+k*(dx*Math.cos(a)+dy*Math.sin(a)),h*.76-k*(dy*Math.cos(a)-dx*Math.sin(a)));
    point(u,z,k*Math.cos(da),-k*Math.sin(da));
    assert(px>=0&&px<w&&py>=0&&py<h,'wheel clipped');
  }
  if(mark){
    const [row,mid]=mark;
    const zoom=16.2;
    point(...scene.marker,w/2+k*((mid+.5)*1000/96-500)/zoom,h*.76-k*(600-(row+.5)*800/96)/zoom);
  }
  assert.deepEqual(scene.green,native.green(frame));
  assert.equal(scene.measures[1],v[46]+'/'+native.tiles);
  assert.equal(scene.measures[2],Math.hypot(v[3],v[4]).toFixed(1));
  stats.green+=scene.green.length;stats.scenes++;
}
function complete(scene){
  const {n,seed}=scene,native=data[seed];
  assert.equal(scene.cycle,n);
  pose(scene,n,n<=32?n:n-1);
  if(!n)return;
  assert.equal(scene.code,'s.score+=s.reward;');
  assert.equal(scene.path,scene.finished?'policy → … → step':'tick › step');
  assert(Math.abs(+scene.result-native.sum[n])<1e-6);
  assert.equal(scene.measures[0],native.sum[n].toFixed(2));
  assert.equal(scene.measures[3],native.memory(n-1)[0].toFixed(1));
  assert(scene.cmd.every((x,i)=>Math.abs(x-native.command(n-1)[i])<.00501));
  assert.equal(scene.end,n===native.steps);
}
async function layout(width,modeName){
  const broken=await page.evaluate(async()=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const out=[],bench=document.querySelector('.dr-bench');
    const rect=x=>x.getBoundingClientRect();
    const all=(host,s)=>Array.from(host.querySelectorAll(s));
    const parent=rect(bench);
    const hot=bench.querySelector('.dr-source:not([hidden]) .dr-now');
    if(hot){
      const pos=rect(hot),bar=rect(bench.querySelector('.dr-files')),edge=rect(bench.querySelector('.scrollcode'));
      if(pos.top<bar.bottom-1||pos.bottom>edge.bottom+1)out.push(['source highlight',pos.top,pos.bottom,bar.bottom,edge.bottom]);
    }
    const title=el=>el.className||el.tagName;
    for(const el of all(bench,'.stage,.editor,.dr-side,.dr-board,.dr-road,.dr-field,canvas,.measure,.dr-results,.dr-results table,.dr-controls,.dr-command,.dr-bar,.dr-caption,.dr-points,.editor-head,.tools,.watch,.dr-files')){
      if(!el.offsetHeight)continue;
      const b=rect(el);
      if(b.left<parent.left-1||b.right>parent.right+1||el.scrollWidth>el.clientWidth+2)out.push([title(el),'overflow',Math.round(b.width),el.scrollWidth]);
    }
    for(const box of all(bench,'.stage-head,.dr-controls,.dr-caption,.dr-points,.dr-bar,.measure,.editor-head,.tools,.dr-files')){
      const nodes=all(box,'select,button,.measure>span,.dr-caption>*,.dr-points>*,.dr-bar b,.dr-bar span,.elapsed,.program-size').filter(x=>x.offsetHeight);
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
  const widths=[320,350,375,390,425,455,490,520,767,820,821,900,1024,1376];
  await click('.dr-split');
  for(const tab of ['trace','raw','guide','calls']){
    await mode(tab==='calls'?'trace':tab);
    if(tab==='calls')await click('.exec-button');
    for(const width of widths){
      await page.setViewportSize({width,height:990});
      await layout(width,tab);
      const scene=await snap();
      assert.equal(scene.n,291);
      pose(scene,290,290,[26,62]);
      if((width===320||width===1376)&&tab!=='calls')await shot((zh?'zh':'en')+'-'+width+'-'+tab);
    }
    if(tab==='calls')await click('.exec-button');
  }
}
try{
  await open(false);
  const root=await snap();
  assert.equal(root.seed,2);complete(root);
  const ops=await page.evaluate(()=>{
    const list=[];
    for(let i=0;i<96;i++){
      document.querySelector('.dr-bench .step').click();
      const s=window.readDrive();list.push(s);
      if(s.code==='s.score+=s.reward;')break;
    }
    return list;
  });
  let wheels=0,moved=false;
  for(const s of ops){
    assert.equal(s.cycle,1);assert.equal(s.n,1);
    if(s.code.includes('Box2D.motor')){
      const [index]=JSON.parse(s.result);
      assert.equal(index,wheels++);assert.equal(s.path,'tick › step › integrate › tire › Box2D.motor');
    }
    if(s.code.includes('Box2D.Step')){
      assert.equal(s.path,'tick › step › integrate › Box2D.Step');moved=true;
    }
    if(s.code.includes('capture'))assert.equal(s.result,'912');
    pose(s,Number(moved),Number(ops.findIndex(p=>p.code.includes('capture'))<=ops.indexOf(s)));
  }
  assert.equal(wheels,4);
  await click('.exec-button');
  const calls=await page.locator('.exec-list li button').evaluateAll(items=>items.map(it=>({
    name:it.title,path:it.querySelector('code').textContent,value:it.querySelector('output').textContent,
  })));
  assert.deepEqual(calls.map(c=>[c.name,c.value]),ops.map(s=>[s.code,s.result]));
  assert.equal(calls.filter(c=>c.path.includes('tire › Box2D.motor')).length,4);
  const id=calls.findIndex(c=>c.name.includes('Box2D.motor'));
  await page.locator('.exec-list li button').nth(id).click();
  assert.equal(await page.locator('.listing .current:visible').first().textContent(),calls[id].value);
  assert.deepEqual((await snap()).wheels,ops.at(-1).wheels);
  await click('.dr-split');
  const turn=await snap();
  assert.equal(turn.n,291);assert.equal(turn.result,'[26, 62]');
  assert.equal(turn.path,'tick › policy › trace');
  assert.equal(turn.mean,'Mean 36.6');assert.equal(turn.band,'Path 62');
  pose(turn,290,290,[26,62]);
  await click('.dr-guides');const plain=await snap();
  pose(plain,290);assert.equal(plain.count,0);assert.equal(plain.marker,null);
  await click('.dr-guides');
  await click('.dr-map');assert.equal((await snap()).wheels.length,0);
  await click('.dr-map');assert.deepEqual((await snap()).wheels,turn.wheels);
  await mode('raw');assert((await snap()).file.includes(turn.code));
  await click('.step');const next=await snap();assert(next.file.includes(next.code));
  assert.equal(next.n,291);pose(next,290);
  await click('.dr-frame');
  assert((await snap()).file.includes('s.score+=s.reward;'));
  await click('.step');assert((await snap()).file.includes('a.memory;'));
  assert.equal(requests.length,0);
  const select=page.locator('.dr-files select');
  for(const file of ['policies/carracing.py','policies/readable/carracing_readable.py','evaluate.py']){
    await select.selectOption(file);
    await page.waitForSelector('.dr-row');
    assert.equal(await page.locator('.dr-files span').textContent(),'SHA verified');
    const actual=await page.locator('.dr-row').evaluateAll(rows=>rows.map(s=>s.textContent.replace(/\u200b/g,'')).join('\n'));
    assert.equal(actual,await readFile(join(checkout,file),'utf8'));
  }
  tamper=true;
  await select.selectOption('policies/carracing.py');
  await page.waitForSelector('.dr-info:text("Verification unavailable")');
  assert.equal(await page.locator('.dr-row').count(),0);
  assert.equal(requests.length,4);
  tamper=false;
  await select.selectOption('live');await mode('trace');
  await click('.dr-brake');
  const brake=await snap();
  assert.equal(brake.n,74);assert.equal(brake.path,'tick › policy › steer');
  assert(Math.abs(Number(brake.result)-data[2].command(73)[2])<1e-6);
  pose(brake,73);
  await click('.dr-frame');complete(await snap());assert.equal((await snap()).n,74);
  await click('.dr-frame');complete(await snap());assert.equal((await snap()).n,75);
  await click('.dr-end');complete(await snap());assert.equal((await snap()).n,1000);
  await click('.reset');complete(await snap());
  await page.locator('.dr-bench').scrollIntoViewIfNeeded();
  const auto=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const snapshots=[],start=performance.now(),toggle=document.querySelector('.dr-bench .toggle');
    let halted=0,back=false,paused;
    toggle.click();
    function inspect(time){
      if(time-start>10000){reject(Error('Autoplay timeout'));return}
      const s=window.readDrive();
      if(s.n!==snapshots.at(-1)?.n)snapshots.push(s);
      if(s.n>=9&&!halted){halted=time;paused=s;toggle.click()}
      if(halted&&!back){
        const last=paused;
        if(s.n!==last.n||JSON.stringify(s.wheels)!==JSON.stringify(last.wheels)){reject(Error('Pause drift'));return}
        if(time-halted>220){back=true;toggle.click()}
      }
      if(s.n>=95&&back){toggle.click();resolve(snapshots)}else requestAnimationFrame(inspect);
    }
    requestAnimationFrame(inspect);
  }));
  assert(auto.length>=15);
  for(const s of auto)complete(s);
  stats.auto=auto.length-1;
  await click('.reset');
  await page.locator('.speed select').selectOption('trace');
  await click('.toggle');
  await page.waitForFunction(()=>window.readDrive().code.includes('a.memory;'));
  await click('.toggle');
  const held=await snap();
  assert.equal(held.n,1);assert.equal(held.path,'tick › policy');
  pose(held,0);
  await page.locator('.speed select').selectOption('1');
  console.log('Pause, playback, body, inputs, calls and source OK',stats);
  await responsive(false);
  await mode('guide');
  const table=await page.locator('.dr-results table').evaluate(el=>Array.from(el.tBodies[0].rows,r=>Array.from(r.cells,c=>c.textContent)));
  const results=JSON.parse(await readFile(join(here,'summary.json')));
  for(const [j,set] of ['dev','held_out'].entries()){
    const m=results[set];
    assert.deepEqual(table[j].slice(1),[m.mean.toFixed(4),m.mean.toFixed(4),m.at_least_900+'/'+m.seeds]);
  }
  await click('.dr-loss');
  const lost=await snap();
  assert.equal(lost.seed,1052);assert.equal(lost.n,556);assert.equal(lost.path,'tick › policy › recover');
  assert.equal(lost.count,0);assert.equal(lost.result,'0.8');
  pose(lost,555);await shot('recovery');
  await click('.dr-end');complete(await snap());
  assert.equal(await page.locator('[data-dr=track] option').count(),100);
  await page.locator('[data-dr=track]').selectOption('1001');
  await click('.dr-split');
  const heldOut=await snap();
  assert.equal(heldOut.seed,1001);assert.equal(heldOut.n,373);pose(heldOut,372,372,[26,46]);
  await click('.dr-end');complete(await snap());
  assert.equal((await snap()).n,872);
  await open(true);await responsive(true);
  await page.locator('[data-dr=set]').selectOption('test');
  await click('.dr-split');
  const zh=await snap();
  assert.equal(zh.band,'连通 46');assert.equal(zh.mean,'均值 27.6');
  assert.equal(new URL(page.url()).searchParams.get('lang'),'zh');
  assert.equal(new URL(page.url()).searchParams.get('track'),'1001');
  assert.deepEqual(failures,[]);
  console.log('Ready',stats);
}finally{await browser.close()}
