// Inspect the real gallery page. Record Canvas path submissions without
// exposing any native observation, action or state to the running page.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {upstream} from '../../../docs/lab/drive/engine.js';
import {release} from '../../../docs/lab/drive/source.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const [input,checkout]=process.argv.slice(2);
if(!input||!checkout)throw Error('Pass the native reference folder and pinned upstream folder.');
const here=fileURLToPath(new URL('.',import.meta.url));
const results=JSON.parse(await readFile(join(here,'summary.json'))).results;
const stats={layouts:0,snapshots:0,silhouettes:0,maxPixelError:0,inputs:0,auto:0};
const widthList=[320,350,375,390,401,425,455,490,520,767,820,821,900,1024,1376];
const modes=['highway','roundabout'];
const data={};
for(const kind of modes){
  const refs=data[kind]={};
  for(const seed of [70040000,kind==='highway'?70040001:70040085,0,100,227]){
    const buf=gunzipSync(await readFile(join(input,kind,seed+'.gz')));
    const cut=buf.indexOf(10),m=JSON.parse(buf.subarray(0,cut)),raw=buf.subarray(cut+1);
    const start=(m.steps+1)*100;
    refs[seed]={...m,sensor:t=>Array.from({length:25},(_,j)=>raw.readFloatLE(t*100+j*4)),
      carsAt:t=>Array.from({length:m.cars},(_,id)=>Array.from({length:15},(_,j)=>
        raw.readDoubleLE(start+((m.cars*t+id)*15+j)*8)))};
  }
}

const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
const page=await browser.newPage({viewport:{width:1376,height:990},reducedMotion:'reduce'});
page.setDefaultTimeout(12000);
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.stack));
let tamper=false;
const base='https://raw.githubusercontent.com/'+upstream+'/'+release.commit+'/';
await page.route(base+'**',async route=>{
  const file=route.request().url().slice(base.length);
  requests.push(file);
  if(!Object.hasOwn(release.files,file))return route.abort();
  if(!tamper&&process.env.REMOTE_SOURCE==='1')return route.continue();
  const bytes=await readFile(join(checkout,file));
  await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'text/plain',
    body:tamper?Buffer.concat([bytes,Buffer.from('\n')]):bytes});
});
await page.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,context=new WeakMap();
  const trace=ctx=>{
    if(!context.has(ctx))context.set(ctx,{active:ctx.canvas.matches('.rt-screen canvas'),bodies:[],path:[],colors:[]});
    return context.get(ctx);
  };
  for(const name of ['fillRect','beginPath','moveTo','lineTo','fill','stroke']){
    const original=proto[name];
    proto[name]=function(...args){
      const x=trace(this);
      if(x.active){
        if(name==='fillRect'&&args[0]===0&&args[1]===0){x.bodies=[];x.colors=[]}
        else if(name==='beginPath')x.path=[];
        else if(name==='lineTo'||name==='moveTo'){
          const m=this.getTransform();
          x.path.push([args[0]*m.a+m.e,args[1]*m.d+m.f]);
        }else if(name==='fill'&&x.path.length===8&&['#ffba4b','#65d5e1','#a4b6bd','#ff7159'].includes(this.fillStyle)){
          x.bodies.push([this.fillStyle,x.path]);
        }else if(name==='stroke'&&this.getLineDash()[0]===4)x.colors.push(this.strokeStyle);
      }
      return original.apply(this,args);
    };
  }
  const q=sel=>document.querySelector('.dr-bench '+sel);
  const text=sel=>q(sel)?.textContent||'';
  window.readTraffic=()=>{
    const c=q('canvas'),x=trace(c.getContext('2d'));
    const w=c.clientWidth,h=c.clientHeight;
    const m=Array.from(q('.measure').querySelectorAll('b'),e=>e.textContent);
    const source=q('.dr-now'),r=source?.getBoundingClientRect();
    return {w,h,kind:q('[data-dr=task]').value,seed:+q('[data-dr=scenario]').value,
      frame:+m[3],score:+m[0],speed:parseFloat(m[1]),steer:+m[2],end:q('.dr-end').disabled,
      time:text('.elapsed'),phase:text('.dr-phase span'),wide:q('.dr-map').ariaPressed==='true',
      labels:['b','span'].map(tag=>text('.rt-plan .dr-caption '+tag)),
      metrics:Array.from(q('.rt-metrics').querySelectorAll('b'),e=>e.textContent),
      obs:Array.from(q('tbody').rows,row=>Array.from(row.cells,cell=>Number(cell.title.split(' ').at(-1)))).flat(),
      input:+text('.rt-input .dr-caption span').split(' ')[1],
      highlights:Array.from(q('.rt-input tbody').rows,(row,i)=>row.matches('.rt-focus')?i:-1).filter(i=>i>=0),
      colors:x.colors,bodies:x.bodies.map(([color,pts])=>[color,pts.map(([a,b])=>[a*w/c.width,b*h/c.height])]),
      code:text('.listing .on .statement code'),path:text('.exec-path'),cycle:+q('.exec-bar').dataset.cycle,
      trace:!q('.listing').hidden&&q('.exec-path')?.offsetHeight>0,
      result:text('.watch output'),watch:text('.watch span'),raw:source?.offsetHeight?source.textContent:'',line:source?.dataset.line,
      hot:r&&r.top>=q('.dr-files').getBoundingClientRect().bottom-1&&r.bottom<=q('.scrollcode').getBoundingClientRect().bottom+1};
  };
});
const el=s=>page.locator('.dr-bench '+s);
const read=()=>page.evaluate(()=>window.readTraffic());
const click=s=>el(s).click();
const mode=which=>click('[data-version='+which+']');
function close(x,y,tol,context){
  const d=Math.abs(x-y);
  if(!(d<=tol))throw Error(JSON.stringify({x,y,tol,context}));
  return d;
}
function verify(s){
  const {kind,seed,w,h,frame,wide}=s,r=data[kind][seed];
  assert(frame>=0&&frame<=r.steps*r.hz);
  if(s.trace)assert.equal(s.input,Math.max(0,s.cycle-1));
  assert.equal(s.obs.length,25);
  const expected=r.sensor(s.input);
  for(const [j,x] of s.obs.entries())close(x,expected[j],1e-7,['sensor',s.input,j]);
  stats.inputs+=25;
  const cars=r.carsAt(frame);
  const [x,y,,v]=cars[0];
  close(parseFloat(s.time),frame/r.hz,.00501,'time');
  close(s.speed,v,.0501,'speed');
  let at;
  if(kind==='highway'){
    const k=Math.min(w/28,h/125);
    at=(u,z)=>wide?[w/2+(z-4)*k,h*.78-(u-x)*k]:
      [w/2+Math.min(w*1.12,h*1.38)*(z-4)/Math.max(8,36+u-x),h*(-.25+.98*36/Math.max(8,36+u-x))];
  }else{
    const k=wide?Math.min(w,h)/145:Math.min(w/77,h/86);
    const cx=Math.max(x-.34*w/k,Math.min(x+.34*w/k,wide?0:5));
    const cy=Math.max(y-.36*h/k,Math.min(y+.36*h/k,wide?0:7));
    at=(u,z)=>[w/2+(u-cx)*k,h/2+(z-cy)*k];
  }
  const visible=cars.filter(([x,y])=>{
    const [u,z]=at(x,y);
    return u>=-50&&u<=w+50&&z>=-50&&z<=h+65;
  }).reverse();
  assert.equal(s.bodies.length,visible.length,'visible vehicles');
  const shape=[[-2.5,-.75],[-2.24,-1],[1.94,-1],[2.5,-.72],[2.5,.72],[1.94,1],[-2.24,1],[-2.5,.75]];
  for(const [i,[u,z,a]] of visible.entries()){
    const c=Math.cos(a),d=Math.sin(a);
    const pts=s.bodies[i][1];
    for(const [j,[f,l]] of shape.entries()){
      const p=at(u+f*c-l*d,z+f*d+l*c);
      for(const k of [0,1])stats.maxPixelError=Math.max(stats.maxPixelError,close(p[k],pts[j][k],.002,[kind,seed,frame,i,j]));
    }
    stats.silhouettes++;
  }
  if(s.labels[0]==='Applied'||s.labels[0]==='已施加')assert.equal(parseInt(s.labels[1]),r.decisions[s.input][0]);
  if(s.end){
    assert.equal(frame,r.steps*r.hz);
    close(s.score,r.score,.00051,'return');
    assert.equal(s.bodies.at(-1)[0],r.crash?'#ff7159':'#ffba4b');
  }
  if(s.raw){
    assert.equal(s.watch,'JS · L'+s.line);
    assert(s.raw.includes(s.code));
    assert(s.hot,'visible active source row');
  }
  stats.snapshots++;
  return s;
}
const inspect=async()=>verify(await read());
async function open(kind,zh=false){
  const url=new URL(site.href);url.hash='drive';
  if(zh)url.searchParams.set('lang','zh');
  url.searchParams.set('traffic',kind);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await el('.rt-hazard').waitFor();await el('.listing .statement').first().waitFor();
  assert.equal(await page.getAttribute('html','lang'),zh?'zh-CN':'en');
  assert.equal(await el('[data-dr=set] option').count(),3);
  assert.equal(await el('[data-dr=scenario] option').count(),256);
  assert.equal(await el('.program-size').textContent(),'998 B → JS');
  const source=await page.getAttribute('.original-link','href');
  assert(source.endsWith(release.commit+'/policies/'+kind+'.py'));
  if(process.env.CHECK_LINKS==='1'){
    assert.equal(await page.getAttribute('#run-checks','data-method'),'drive/traffic/README.md');
    assert((await page.textContent('#check-title')).includes(kind));
  }
  await el('.stage').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.rt-screen canvas').width!==300);
  assert.equal((await inspect()).frame,0);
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
    for(const el of all(bench,'.stage,.editor,.dr-side,.dr-board,.dr-road,.rt-input,.rt-input table,.rt-input td,.rt-plan,.rt-metrics,.rt-metrics>div,.dr-caption,canvas,.measure,.dr-results,.dr-results table,.dr-controls,.dr-command,.dr-bar,.dr-caption,.dr-points,.editor-head,.tools,.watch,.dr-files')){
      if(!el.offsetHeight)continue;
      const b=rect(el);
      if(b.left<parent.left-1||b.right>parent.right+1||el.scrollWidth>el.clientWidth+2)out.push([title(el),'overflow',Math.round(b.width),el.scrollWidth]);
    }
    for(const box of all(bench,'.stage-head,.dr-controls,.dr-caption,.rt-metrics>div,.measure,.editor-head,.tools,.dr-files')){
      const nodes=all(box,'select,button,.measure>span,.dr-caption>*,.rt-metrics>div>*,.elapsed,.program-size').filter(x=>x.offsetHeight);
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

async function responsive(){
  await click('.rt-hazard');
  for(const tab of ['trace','raw','guide','calls']){
    await mode(tab==='calls'?'trace':tab);
    if(tab==='calls')await click('.exec-button');
    for(const width of widthList){
      await page.setViewportSize({width,height:990});
      await layout(width,tab);
      await inspect();
    }
    if(tab==='calls')await click('.exec-button');
  }
}
async function stepThrough(kind){
  const ring=kind==='roundabout';
  await click('.rt-hazard');
  const h=await inspect();
  assert(h.colors.includes('#ff7159'));
  if(ring){
    assert.equal(h.result,'true');assert.equal(h.path,'tick › roundabout › unsafe');
    assert.deepEqual(h.highlights,[2]);
    assert.equal(h.metrics[0],'1.35 s');assert.equal(h.metrics[1],'8.4 m');
    assert.equal(h.frame,0);
  }else{
    assert(+h.result<0);assert.equal(h.path,'tick › highway › solve › solve › project › safety');
    assert.equal(h.metrics[0],'2 / 3');assert.equal(h.metrics[1],'-1.39 m');
    assert.equal(h.frame,10);
  }
  await click('.exec-button');
  assert((await el('.exec-button').getAttribute('aria-expanded'))==='true');
  await click('.exec-button');
  await click('.rt-alt');
  const alt=await inspect();
  assert.equal(alt.frame,ring?75:5);
  if(ring){
    assert.equal(alt.path,'tick › roundabout');
    assert.equal(alt.result,'0');assert.equal(alt.colors.length,0);
    assert.equal(alt.labels[1],'0 Left');
  }else{
    assert(alt.path.includes(' › mergeRisk › space'));assert.equal(alt.result,'true');
  }
  await click('.dr-map');assert((await inspect()).wide);
  await click('.dr-guides');assert.deepEqual((await inspect()).colors,[]);
  await click('.dr-guides');await click('.dr-map');
  await mode('raw');
  const raw=await inspect();
  assert(raw.raw.includes(ring?"'inside'":"'risk'"));
  await click('.dr-frame');
  const first=await inspect();
  assert.equal(first.frame,alt.frame+1);
  assert(first.raw.includes("'clock'"));
  const paused=await page.evaluate(()=>{
    const visit=[];
    for(let i=0;i<5;i++){
      document.querySelector('.dr-bench .step').click();
      visit.push(window.readTraffic());
    }
    return visit;
  });
  const expected=['actuator','traffic','motion','contacts','clock'];
  for(const [i,n] of paused.entries()){
    verify(n);
    assert.equal(n.frame,first.frame+Number(i>=2));
    assert(n.raw.includes("'"+expected[i]+"'"));
  }
  await click('.rt-second');
  const feedback=await inspect();
  assert.equal(feedback.frame,ring?90:10);assert(feedback.raw.includes("'return'"));
  await click('.step');
  const next=await inspect();
  assert.equal(next.frame,feedback.frame);
  assert.equal(next.input,feedback.input+1);
  assert.notDeepEqual(next.obs,feedback.obs);
  assert(next.raw.includes(ring?"'position'":"'ego'"));
  await mode('trace');
  assert.equal((await inspect()).path,'tick › '+kind);
  await click('.dr-end');
  assert((await inspect()).end);
  await mode('guide');
  const table=await el('.dr-results table').evaluate(e=>Array.from(e.tBodies[0].rows,r=>Array.from(r.cells,c=>c.textContent)));
  for(const [j,key] of ['test','dev','extra'].entries()){
    const result=results[kind].groups[key];
    assert.deepEqual(table[j].slice(1),[result.meanNative.toFixed(4),result.meanBrowser.toFixed(4),result.crashes+'/'+result.count]);
  }
  await click('.dr-loss');
  const crash=await inspect();
  assert(crash.path.includes(' › collisions › contact'));assert.equal(crash.bodies.at(-1)[0],'#ff7159');
  assert(!crash.end);assert.equal(crash.frame,ring?104:11);
  await click('.dr-end');assert((await inspect()).end);
  for(const i of [1,2]){
    await el('[data-dr=set]').selectOption(String(i));
    assert.equal(await el('[data-dr=scenario] option').count(),i===1?32:128);
    await click('.dr-end');
    const final=await inspect();
    assert(final.end);assert.equal(final.seed,i===1?0:100);
  }
  await el('[data-dr=scenario]').selectOption('227');
  assert.equal(new URL(page.url()).searchParams.get('scenario'),'227');
  await click('.reset');await click('.dr-end');
  assert((await inspect()).end);
}

async function playback(kind){
  await el('[data-dr=set]').selectOption('0');
  await click('.reset');
  await el('.speed select').selectOption('2');
  const frames=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const toggle=document.querySelector('.dr-bench .toggle');
    const history=[];
    let held=0,back=false,paused;
    const finish=window.readTraffic().kind==='highway'?12:30;
    const start=performance.now();
    toggle.click();
    function frame(now){
      const n=window.readTraffic();
      if(n.frame!==history.at(-1)?.frame)history.push(n);
      if(n.frame>=3&&!held){held=now;paused=n;toggle.click()}
      if(held&&!back){
        if(JSON.stringify(n)!==JSON.stringify(paused)){reject(Error('Drift while paused'));return}
        if(now-held>150){back=true;toggle.click()}
      }
      if(now-start>9000){reject(Error('Playback stalled'));return}
      if(n.frame>=finish){toggle.click();resolve(history)}
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  assert(frames.length>=8,'Too few frames');
  for(const s of frames)verify(s);
  stats.auto+=frames.length;
  await click('.reset');await el('.speed select').selectOption('trace');
  await click('.toggle');
  await page.waitForFunction(()=>window.readTraffic().cycle===1);
  await click('.toggle');
  const start=await inspect();
  assert.equal(start.frame,0);assert.equal(start.path,'tick › '+kind);
  await el('.speed select').selectOption('1');
}

async function sources(kind){
  await mode('raw');
  const files=el('.dr-files select');
  const policy='policies/'+kind+'.py';
  for(const file of [kind+'.js','engine.js','roads.js','networks.js','random.js','dynamics.js']){
    await files.selectOption(file);
    assert((await el('.dr-files a').getAttribute('href')).endsWith('drive/traffic/'+file));
    assert((await el('.dr-lines').textContent()).length>1900);
  }
  for(const file of [policy,'evaluate.py']){
    await files.selectOption(file);
    await page.waitForFunction(()=>document.querySelector('.dr-files span').textContent==='SHA verified');
    const lines=await el('.dr-lines .dr-row').allTextContents();
    assert.equal(lines.map(line=>line==='\u200b'?'':line).join('\n'),await readFile(join(checkout,file),'utf8'));
  }
  tamper=true;
  await files.selectOption(policy);
  await page.waitForFunction(()=>document.querySelector('.dr-info')?.textContent.startsWith('Verification unavailable'));
  assert.equal(await el('.dr-lines .dr-row').count(),0);
  tamper=false;
  await mode('trace');
}
async function switchTo(kind,zh){
  await el('[data-dr=task]').selectOption(kind);
  await page.waitForFunction(kind=>document.querySelector('[data-dr=task]')?.value===kind&&
    !!document.querySelector(kind==='car'?'.dr-split':'.rt-hazard'),kind);
  await el('.listing .statement').first().waitFor();
  const {hash,searchParams}=new URL(page.url());
  assert.equal(hash,'#drive');
  assert.equal(searchParams.get('traffic'),kind==='car'?null:kind);
  assert.equal(searchParams.get('scenario'),null);
  assert.equal(searchParams.get('track'),null);
  assert.equal(searchParams.get('lang'),zh?'zh':null);
}
try{
  for(const kind of modes){
    await open(kind);
    await stepThrough(kind);
    await playback(kind);
    assert.equal(requests.length,kind==='highway'?0:3);
    await sources(kind);
    if(!process.env.QUICK)await responsive();
    console.log(kind,'OK',stats);
  }
  await open('highway',true);
  if(!process.env.QUICK)await responsive();
  await switchTo('roundabout',true);
  if(!process.env.QUICK)await responsive();
  await switchTo('car',true);
  assert.equal(await el('[data-dr=track] option').count(),16);
  await switchTo('highway',true);
  assert.equal((await inspect()).frame,0);
  assert.equal(requests.length,6);
  assert.deepEqual(errors,[]);
  console.log('Pass',stats);
}finally{await browser.close()}
