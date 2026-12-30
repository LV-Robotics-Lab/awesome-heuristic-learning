// The UI check reads normal worker messages and actual Three.js matrices.
// The live worker, policy, renderer and scheduler are left intact.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:4348/');
const directory=process.argv[2];
if(directory)fs.mkdirSync(directory,{recursive:true});
const launch={headless:true,args:['--renderer-process-limit=1','--num-raster-threads=1','--enable-unsafe-swiftshader']};
if(process.env.HP_BROWSER)launch.channel=process.env.HP_BROWSER;
const browser=await chromium.launch(launch);
const frame=async p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
const failures=[];
try{
  const p=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'});
  p.on('pageerror',e=>{failures.push(e.message);console.error(e.message.slice(0,400))});
  p.setDefaultTimeout(30000);
  await p.route('**/*',r=>r.request().url().startsWith(base.origin)?r.continue():r.abort());
  await p.addInitScript(()=>{
    const Original=window.Worker;
    window.n=0;
    window.Worker=class extends Original{
      constructor(url,options){
        super(url,options);
        if(!String(url).includes('lab/worker.js'))return;
        window.currentWorker=this;
        this.addEventListener('message',({data})=>{
          if(window.currentWorker!==this)return;
          if(data.error)window.failure=data.error;
          if(data.start)window.first=data;
          window.s=data;window.n++;
        });
      }
    };
  });
  const wait=async (condition,arg)=>{
    await p.waitForFunction(condition,arg);
    const error=await p.evaluate(()=>window.failure||null);
    assert.equal(error,null);
  };
  const ready=mode=>wait(mode=>window.failure||(
    !!window.first&&document.querySelector('.toggle')?.disabled===false&&
    (mode==='envpool'?window.first.camera.scene==='swim':window.first.camera.mode===mode)&&
    window.first?.camera?.scene&&document.querySelector('.robot-view')
  ),mode);
  async function matrixMonitor(){
    await p.evaluate(async baseURL=>{
      const T=await import(new URL('lab/vendor/three.module.min.js',baseURL));
      const old=T.Scene.prototype.onBeforeRender;
      T.Scene.prototype.onBeforeRender=function(...args){
        const robot=this.children.filter(o=>o.isGroup);
        if(robot.length)window.rendered=robot.map(o=>o.matrixWorld.toArray());
        return old.apply(this,args);
      };
    },base.href);
    await p.locator('.home').click();
    await wait(()=>window.rendered?.length===window.first.shapes.length);
  }
  async function inspect(){
    return p.evaluate(()=>{
      const {s,first,rendered}=window;
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      const rows=Array.from(document.querySelectorAll('.listing>div'));
      check(rows.length===first.lines.length,'Source row count');
      check(rows.findIndex(r=>r.classList.contains('on'))===s.line,'Active row');
      if(s.line>=0)check(s.trace.ops.at(-1).line===s.line,'Last event');
      check(Number(document.querySelector('.robot-view').dataset.step)===s.motion.step,'Displayed step');
      check(document.querySelector('.elapsed').innerText===s.time,'Displayed time');
      check(rendered.length===first.shapes.length,'Geometry count');
      for(let k=0;k<rendered.length;k++){
        const i=first.shapes[k].i,m=rendered[k];
        for(let j=0;j<3;j++){
          check(m[12+j]===s.pos[3*i+j],'Position for geom '+i);
          for(let l=0;l<3;l++)check(m[l*4+j]===s.rot[i*9+j*3+l],'Rotation for geom '+i);
        }
      }
      return {line:s.line,code:first.lines[s.line]?.trim(),value:s.values[s.line],cycle:s.trace.seq,
        time:s.time,step:s.motion.step,seed:s.motion.seed,applied:s.motion.applied,pending:s.motion.pending,
        command:s.motion.proposed,stats:s.motion.stats,jam:s.motion.jam,
        op:s.trace.ops.at(-1),pose:[...s.pos,...s.rot],done:s.done};
    });
  }
  async function press(selector){
    const before=await p.evaluate(()=>window.n);
    await p.locator(selector).click();
    await wait(n=>window.n>n,before);
    return inspect();
  }
  const shot=async tag=>{
    if(directory)await p.locator('.bench').screenshot({path:path.join(directory,tag+'.png')});
  };
  async function layouts(kind){
    for(const width of [1440,1160,1122,1000,861,845,830,821,820,580,500,415,406,373,375,350,320]){
      await p.setViewportSize({width,height:910});
      await frame(p);
      if([1440,830,375,320].includes(width))await shot(kind+'-'+width);
      const issues=await p.evaluate(()=>{
        const elements=['.pool-scene select','.pool-policy','.seed','.elapsed','.km-status','.home','.pool-finish','.grasp-jump'];
        const stage=document.querySelector('.stage').getBoundingClientRect(),issues=[];
        const boxes=elements.map(k=>[k,document.querySelector(k)?.getBoundingClientRect()]).filter(([,b])=>b?.width);
        for(let i=0;i<boxes.length;i++){
          const [k,a]=boxes[i];
          if(a.left<stage.left-1||a.right>stage.right+1)issues.push([k,'outside']);
          for(const [l,b] of boxes.slice(i+1)){
            const x=Math.min(a.right,b.right)-Math.max(a.left,b.left);
            const y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
            if(x>5&&y>3)issues.push([k,l,Math.round(x),Math.round(y)]);
          }
        }
        const meter=document.querySelector('.measure');
        if(meter.scrollWidth>meter.clientWidth+1)issues.push(['measure',meter.scrollWidth-meter.clientWidth]);
        if(document.documentElement.scrollWidth>innerWidth+1)issues.push(['page width']);
        return issues;
      });
      for(const issue of issues)failures.push([kind,width,...issue]);
    }
    await p.setViewportSize({width:1440,height:930});await frame(p);
  }
  async function load(route,mode){
    await p.goto(new URL(route,base).href);
    await ready(mode);await matrixMonitor();
    const first=await inspect();
    assert.equal(first.step,0);assert.equal(first.line,-1);
    assert.equal(await p.locator('.lab-tabs [aria-current]').getAttribute('href'),'#envpool');
  }
  async function pausedRun(){
    const old=await inspect();
    await p.locator('.toggle').click();
    await wait(n=>s.motion.step>=n+5,old.step);
    await p.locator('.toggle').click();
    await p.waitForTimeout(160);
    const a=await inspect();
    await p.waitForTimeout(160);
    assert.deepEqual(await inspect(),a);
    assert.ok(a.step>old.step);
    return a;
  }
  async function variant(value){
    await p.locator('.pool-policy select').selectOption(value);
    await ready(value);
    await frame(p);
  }
  async function chooseSeed(value){
    await p.locator('.seed select').selectOption(String(value));
    await wait(v=>s.motion.seed===v&&s.motion.step>0,value);
    await p.locator('.toggle').click();
    await p.waitForTimeout(160);
    const a=await inspect();assert.equal(a.seed,value);
  }
  await load('?control=kori-quad&policy=ease#kori-locomotion','ease');
  assert.equal(await p.locator('.seed select option').count(),40);
  await layouts('quad');
  await p.locator('.check-toggle').click();
  assert.ok((await p.locator('#run-checks').textContent()).includes('60,000'));
  await p.locator('.check-toggle').click();
  const part=await press('.step');
  assert.equal(part.code,'agent = RestartJam(kind)');
  assert.ok(part.op.calls.some(c=>c.path.endsWith('Dog.__init__ › generate')));
  await press('.step');
  await press('.step');
  assert.equal((await press('.step')).op.owner,'tick › decision › RestartJam.action');
  assert.equal((await press('.reset')).line,-1);
  const a=await press('.grasp-jump');
  assert.equal(a.step,500);assert.equal(a.time,'10.000 s');
  assert.ok(a.stats.before_up!==null);
  await shot('quad-before');
  let returned=false,override=false,dog=false,readyCall=false;
  for(let i=0;i<65&&!returned;i++){
    const b=await press('.step');
    assert.equal(b.step,500);assert.deepEqual(b.pose,a.pose);
    if(b.op.owner.endsWith('RestartJam.action › Restart.action › Dog.action'))dog=true;
    if(b.op.calls?.some(c=>c.path.endsWith('RestartJam.action › Restart.__init__ › Ready.__init__')))readyCall=true;
    if(b.code==='return command')override=true;
    if(b.code==='a = agent.action(ts.observation)'){
      returned=true;assert.notDeepEqual(b.pending,a.applied);
      assert.deepEqual(b.applied,a.applied);assert.notDeepEqual(b.pending,b.command);
    }
  }
  assert.ok(returned&&override&&dog&&readyCall);
  const b=await press('.step');
  assert.equal(b.step,501);assert.ok(b.jam);assert.notDeepEqual(b.pose,a.pose);
  assert.equal(b.code,'ts = e.step(a)');
  await press('.step');
  const gate=await press('.step');assert.equal(gate.value,'t = 501 · False');
  const held=await press('.step');
  assert.deepEqual(held.pending,b.applied);assert.equal(held.op.calls,null);
  assert.deepEqual(held.pose,b.pose);
  const heldResult=await press('.step');
  assert.equal(heldResult.step,502);assert.notDeepEqual(heldResult.pose,held.pose);
  await p.locator('.exec-button').click();
  assert.equal(await p.locator('.exec-list ol li').count(),3);
  await p.locator('.exec-button').click();
  await pausedRun();
  const end=await press('.pool-finish');
  assert.ok(end.done&&end.stats.regain_s>0&&end.stats.steps===1000);
  await shot('quad-end');
  await p.locator('[data-version=raw]').click();
  const raw=await p.locator('.compact').textContent();
  assert.ok(raw.includes('class RestartJam:')&&raw.includes('gait.json')&&raw.includes('7.785433358893748'));
  await p.locator('[data-version=trace]').click();
  await press('.reset');
  await chooseSeed(3627844478);
  await variant('recover');
  const recovery=await inspect();assert.equal(recovery.seed,3627844478);
  await variant('continue');
  assert.equal((await inspect()).seed,3627844478);
  await p.locator('.pool-scene select').selectOption('swim');
  await ready('envpool');
  assert.equal(new URL(p.url()).hash,'#envpool');
  await layouts('envpool');
  await variant('steer');
  assert.equal(new URL(p.url()).hash,'#kori-locomotion');
  assert.equal((await inspect()).seed,141573682);
  await variant('envpool');
  assert.equal(new URL(p.url()).hash,'#envpool');
  await load('?lang=zh&control=swim#kori-locomotion','steer');
  assert.equal(await p.locator('.seed select option').count(),80);
  await layouts('swim');
  await p.locator('.check-toggle').click();
  assert.ok((await p.locator('#run-checks').textContent()).includes('240,000'));
  await p.locator('.check-toggle').click();
  const first=await inspect();
  for(let i=0;i<6;i++){
    const b=await press('.step');
    assert.equal(b.step,0);assert.deepEqual(b.pose,first.pose);
    if(i===3)assert.deepEqual(b.op.calls.map(x=>x.path.split(' › ').at(-1)),['sin','cos']);
    if(i===4)assert.ok(b.op.calls.some(c=>c.path.endsWith('action › np.clip')));
  }
  const move=await press('.step');
  assert.equal(move.step,1);assert.notDeepEqual(move.pose,first.pose);
  assert.ok(move.op.calls.some(c=>c.path.endsWith('mj_step')&&c.n===4));
  const score=await press('.step');assert.ok(score.code.startsWith('score +='));
  assert.equal(score.pose.length,first.pose.length);
  await pausedRun();
  const swim=await press('.pool-finish');
  assert.ok(swim.done);assert.ok(Math.abs(swim.stats.score-356.5151050719348)<1e-8);
  await press('.reset');
  await chooseSeed(518006945);
  await variant('blind');assert.equal((await inspect()).seed,518006945);
  await variant('pulse');
  const pulse=await press('.pool-finish');
  assert.ok(pulse.done&&pulse.stats.score<0);
  await p.locator('[data-version=raw]').click();
  assert.ok((await p.locator('.compact').textContent()).includes('gain[:, :6] = 0'));
  await p.locator('[data-version=guide]').click();
  assert.ok((await p.locator('.guide-text').textContent()).includes('行波'));
  await p.goto(new URL('experiments/?lang=zh',base).href);
  for(const id of ['quad','swimmer']){
    const href=await p.locator('#'+id+' a[href*="kori-locomotion"]').getAttribute('href');
    assert.ok(href.includes('lang=zh')&&href.includes(id==='quad'?'control=kori-quad':'control=swim'));
  }
  assert.deepEqual(failures,[]);
  console.log('Live frames, calls, pause, step, controls, mobile layouts and links passed.',browser.version());
}finally{
  if(failures.length)console.error(JSON.stringify(failures));
  await browser.close();
}
