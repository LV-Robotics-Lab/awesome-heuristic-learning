// Exercise the integrated gallery, including the actual canvas transforms.
// No source replacement or scene clock in the page under test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const here=fileURLToPath(new URL('.',import.meta.url));
const native=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-B',join(here,'native.py')],{maxBuffer:32*1024*1024}));
const site=process.env.SITE||'http://127.0.0.1:8080/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
let shots=0,readings=0;
const errors=[];
function row(task,mode,condition,seed){
  return native.runs.find(r=>r.task===task&&r.mode===mode&&r.condition===condition&&r.seed===seed);
}
const near=(a,b,eps=.01)=>assert(Math.abs(a-b)<eps,'Observed '+a+', expected '+b);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
function checkPose(s,index=s.n-1){
  // Reconstruct the screen coordinates from independent native state.
  const {task:kind,mode,condition,seed,w,h,shapes,marker}=s;
  function sensor(x,y){assert(marker,kind+' sensor crosshair missing');near(marker.x,x);near(marker.y,y);readings++}
  const key={lander:'rocket',corridor:'sub',navigation:'boat',rail:'cart'}[kind];
  const peer=['anchor','candidate'].includes(mode)?'static':'anchor';
  const current=row(kind,mode,condition,seed),other=row(kind,peer,condition,seed);
  const drawn=shapes.filter(q=>q.object===key);
  assert.equal(drawn.length,2,kind+' paired count');
  if(kind!=='rail')drawn.reverse();
  for(const [j,z] of [current.frames[index],other.frames[index]].entries()){
    const {x,y,angle}=drawn[j];
    const noisy=!j&&s.done&&condition==='noise';
    if(kind==='lander'){
      const k=clamp(Math.min(h/306,w/408),.63,1.38);
      const y0=h-22-28*k,dy=(y0-39-34*k)/2.5,dx=Math.min((w/2-26*k)/1.95,dy*2.5/1.48);
      near(x,w/2+dx*z.x_pos);near(y,y0-dy*z.y_alt);near(angle,z.theta,1e-4);
      if(noisy)sensor(w/2+dx*z.obs[0],y0-dy*z.obs[1]);
    }else if(kind==='navigation'){
      const broad=condition==='ood';
      const k=Math.min((w-62)/(broad?2.48:2.04),(h-70)/(mode==='candidate'?1.54:1.10));
      near(x,w/2+k*(z.x_pos+(broad?.235:0)));near(y,h/2+12-k*z.y_pos);
      if(noisy)sensor(w/2+k*z.obs[4],h/2+12-k*z.obs[5]);
    }else if(kind==='corridor'){
      const wide=mode==='candidate'&&['round','noise','sticky','ood'].includes(condition);
      near(x,w*(j?.71:.314));near(y,h/2+10-z.y_pos*(h-70)/(wide?3.42:1.80));
      if(noisy)sensor(w*.314,h/2+10-z.obs[1]*(h-70)/(wide?3.42:1.80));
    }else{
      const k=clamp(Math.min(w/500,h/288),.61,1.36);
      near(x,w/2+z.x_pos*(w-99*k)/6);near(y,(j?.846:.465)*h);
      if(noisy)sensor(w/2+z.obs[0]*(w-99*k)/6,.465*h-19*k);
    }
  }
  if(s.done){
    assert.deepEqual(s.hud,[current.score.toFixed(4),other.score.toFixed(4)]);
    assert(s.code.startsWith('return float('));
    near(Number(s.watch),current.score,5.1e-6);
  }
  shots++;
}

async function verify(zh){
  const page=await browser.newPage({viewport:{width:1376,height:968},reducedMotion:'reduce',deviceScaleFactor:zh?2:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if(['error','warning'].includes(m.type())&&!m.text().includes('favicon'))errors.push(m.text().slice(0,300));
  });
  await page.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype,original={};
    const capture={shapes:[]};
    for(const name of ['drawImage','ellipse','roundRect']){
      original[name]=p[name];
      p[name]=function(...args){
        if(this.canvas.matches('.lb-art canvas')){
          const m=this.getTransform();
          if(name==='drawImage'){
            capture.shapes=[];capture.marker=null;capture.ax=m.a;capture.ay=m.d;
          }else{
            const [x,y,a,b]=args;
            if(name==='ellipse'&&a===5&&b===5&&x!==0)
              capture.marker={x:(m.a*x+m.c*y+m.e)/capture.ax,y:(m.b*x+m.d*y+m.f)/capture.ay};
            const object=name==='ellipse'?
              x===0&&y===-7&&[5,6.4].includes(a)?'rocket':
                x===13&&y===-2&&a===7.5?'sub':x===0&&y===0&&a===15?'boat':null:
              x===-26&&y===-16&&a===52&&b===7?'cart':null;
            if(object)capture.shapes.push({object,x:m.e/capture.ax,y:m.f/capture.ay,
              angle:Math.atan2(m.b/capture.ay,m.a/capture.ax)});
          }
        }
        return original[name].apply(this,args);
      };
    }
    const q=s=>document.querySelector(s);
    window.sample=()=>{
      const val=key=>q('[data-lb="'+key+'"]').value;
      const canvas=q('.lb-art canvas');
      return {
        w:canvas.clientWidth,h:canvas.clientHeight,shapes:capture.shapes.slice(),marker:capture.marker,
        n:Number(q('.elapsed').textContent.split('/')[0]),task:val('bench'),mode:val('controller'),
        seed:Number(val('seed')),condition:val('stress'),code:q('.listing .on code')?.textContent||'',
        watch:q('.watch output').textContent,done:q('.step').disabled,
        line:q('.listing .on b')?.textContent,hud:[...document.querySelectorAll('.lb-hud output')].map(o=>o.textContent),
      };
    };
  });
  const $=s=>page.locator(s),click=s=>$(s).click();
  const pick=(k,v)=>$('[data-lb="'+k+'"]').selectOption(v);
  const mode=kind=>click('[data-version="'+kind+'"]');
  const sample=()=>page.evaluate(()=>window.sample());
  const frame=async()=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))};
  const shot=async label=>{
    if(process.env.OUT)await $('.bench').screenshot({path:join(process.env.OUT,(zh?'zh':'en')+'-'+label+'.png')});
  };
  const open=async path=>{
    await page.goto(site+'?lang='+(zh?'zh':'en')+path+'#loopback');
    await $('.lb-controls').waitFor({timeout:16000});
    await $('.bench').scrollIntoViewIfNeeded();
    await frame();
  };
  const layout=async w=>{
    await page.setViewportSize({width:w,height:w>820?920:812});
    await frame();
    const bad=await page.evaluate(()=>{
      const result=[],root=document.querySelector('.lb-bench');
      for(const s of ['.stage-head','.lb-hud','.lb-pickers','.lb-controls','.measure','.editor-head','.lb-files','.lb-report']){
        const bar=root.querySelector(s);if(!bar||!bar.offsetWidth)continue;
        if(bar.scrollWidth>bar.clientWidth+2)result.push([s,'overflow',bar.scrollWidth,bar.clientWidth]);
        const children=[...bar.children].filter(e=>e.offsetWidth);
        for(const [j,el] of children.entries()){
          const a=el.getBoundingClientRect();
          const parent=bar.getBoundingClientRect();
          if(a.right>parent.right+1||a.left<parent.left-1)result.push([s,j,'spilled']);
          if(el.tagName==='SELECT'){
            const g=document.createElement('canvas').getContext('2d'),cs=getComputedStyle(el);
            g.font=cs.font;
            const target=g.measureText(el.selectedOptions[0].textContent).width+12;
            if(target>el.clientWidth+3)result.push([s,j,'clipped',target,el.clientWidth]);
          }
          for(const b of children.slice(j+1).map(e=>e.getBoundingClientRect())){
            if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)
              result.push([s,j,'overlap']);
          }
        }
      }
      const badge=root.querySelector('.lb-flag');
      if(badge?.offsetWidth){
        const a=badge.getBoundingClientRect();
        for(const el of root.querySelectorAll('.lb-hud span')){
          const b=el.getBoundingClientRect();
          if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)
            result.push(['.lb-flag',el.textContent,'overlap']);
        }
      }
      return result;
    });
    assert.deepEqual(bad,[],(zh?'zh':'en')+' '+w+' '+JSON.stringify(bad));
  };
  await open('');
  assert.equal((await sample()).n,0);
  assert((await $('[data-lb=bench] option:checked').textContent()).includes(zh?'火箭':'Rocket'));
  await click('.check-toggle');
  assert.equal(await $('#run-checks').getAttribute('data-result'),'loopback/results.csv');
  assert((await $('#run-checks').textContent()).includes('13,248'));
  await click('.check-toggle');
  await click('.step');
  assert((await sample()).code.startsWith('wind ='));
  await mode('raw');
  await click('.step');
  assert((await $('.lb-now').textContent()).includes('health ='));
  assert((await sample()).code.startsWith('health ='));
  // Distinguish the two identical corrections by their actual source lines.
  const raw=await page.evaluate(()=>{
    const events=[];
    for(let j=0;j<80;j++){
      document.querySelector('.step').click();
      const {code}=window.sample();
      const text=[...document.querySelectorAll('.lb-now')].map(x=>x.textContent.trim()).join(' ');
      const row=document.querySelector('.lb-now')?.dataset.line;
      events.push({code,text,row:Number(row),file:document.querySelector('.lb-files span').textContent.split(' ')[0]});
      if(code.startsWith('selected ='))break;
    }
    return events;
  });
  assert.deepEqual(raw.filter(x=>x.code.startsWith('thr =')).map(x=>x.row),[200,212]);
  assert.equal(raw.at(-1).file,'complex_tasks.py');
  for(const r of raw)assert.equal(r.code,r.text,r.file+' #'+r.row);
  await $('.lb-files select').selectOption('lander_static.py');
  const reconstructed=await $('.lb-source-row').evaluateAll(lines=>lines.map(e=>e.textContent.replace(/\u200b/g,'')).join('\n'));
  assert.equal(reconstructed,await readFile(join(here,'../../docs/lab/loopback/programs/lander_static.py'),'utf8'));
  await layout(320);await layout(1280);
  await mode('trace');
  await click('.reset');
  const lines=await page.evaluate(()=>{
    const out=[window.sample()];
    for(let i=0;i<100;i++){
      document.querySelector('.step').click();
      const r=window.sample();out.push(r);
      if(r.code.startsWith('step_rewards +='))break;
    }
    return out;
  });
  const last=lines.at(-1);
  assert(last.code.startsWith('step_rewards +='));
  checkPose(last);
  for(let i=1;i<lines.length;i++){
    const curr=lines[i],before=lines[i-1];
    const newCode=curr.code;
    const key=['x_pos','y_alt','theta'].find(k=>newCode.startsWith(k+' ='));
    for(const [j,pose] of curr.shapes.entries()){
      for(const [a,b] of [['x','x_pos'],['y','y_alt'],['angle','theta']])
        near(pose[a],(key===b?last:before).shapes[j][a],1e-5);
    }
  }
  await click('.exec-button');
  const ops=await $('.exec-list li').allTextContents();
  assert.equal(ops.length,lines.length-1);
  assert(ops.some(s=>s.includes('predict_raw › delta'))&&ops.some(s=>s.includes('select_action')));
  const prod=lines.find(q=>q.code.startsWith('prod ='));
  const j=lines.indexOf(prod)-1;
  await $('.exec-list li button').nth(j).click();
  assert.equal(await $('.listing .picked .current').textContent(),prod.watch);
  assert.deepEqual((await sample()).shapes,last.shapes);
  await click('.lb-jump');
  const power=await sample();
  assert(power.code.startsWith('health =')&&power.n===19);
  checkPose(power,17);
  await shot('power');
  for(const w of [320,390,473,524,599,936,1130,1376])await layout(w);
  await click('.lb-end');
  checkPose(await sample());
  await mode('guide');
  assert.equal(await $('.lb-report tbody tr').count(),7);
  assert((await $('.lb-equation').textContent()).includes('0.5625'));
  await mode('trace');
  await pick('controller','dynamic');
  await pick('stress','sticky');
  await click('.lb-jump');
  const repeated=await sample();
  const hold=row('lander','dynamic','sticky',repeated.seed).frames.findIndex(r=>r.reused);
  assert.equal(repeated.n,hold+1);assert(repeated.code.includes('prev_thr'));
  checkPose(repeated,hold-1);
  await click('.reset');
  await $('.speed select').selectOption('trace');
  await click('.toggle');
  await page.waitForFunction(()=>window.sample().code.startsWith('wind ='));
  await click('.toggle');
  const pause=await sample();
  await page.waitForTimeout(650);
  assert.deepEqual(await sample(),pause);
  await click('.step');
  assert((await sample()).code.startsWith('health ='));
  await $('.speed select').selectOption('2');
  await click('.toggle');
  await page.waitForFunction(()=>window.sample().n>=5);
  await click('.toggle');
  const motion=await sample();
  checkPose(motion,motion.code.startsWith('step_rewards')?motion.n-1:motion.n-2);
  await pick('controller','first');
  await pick('stress','shift');await pick('seed','204');
  await click('.lb-end');checkPose(await sample());
  await pick('stress','round');assert.equal((await sample()).seed,104);
  for(const kind of ['corridor','navigation','rail']){
    await pick('bench',kind);await pick('controller','candidate');
    await pick('seed','101');
    await pick('stress','round');
    await click('.lb-end');checkPose(await sample());
    await mode('guide');assert(await $('.lb-warning').isVisible());
    await layout(320);await layout(816);await layout(1376);
    await mode('trace');
    for(const w of [320,375,393,445,814,831,925,1024,1376])await layout(w);
    await shot(kind);
    await pick('stress','sticky');
    await click('.lb-jump');const seen=await sample();
    assert(seen.code.includes('prev_'));checkPose(seen,seen.n-2);
    await layout(320);await layout(375);await layout(514);await layout(1376);
    await pick('controller','anchor');await pick('stress','ood');
    await click('.lb-end');checkPose(await sample());
    await pick('stress','noise');await click('.lb-end');checkPose(await sample());
  }
  await pick('bench','lander');await pick('controller','static');
  await pick('stress','noise');
  for(const w of [320,375,393,445,814,831,925,1024,1376])await layout(w);
  await click('.lb-end');checkPose(await sample());
  for(const w of [320,375,490,521,902,1100,1376])await layout(w);
  await click('.enlarge');await frame();checkPose(await sample());
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{location.hash='langid'});
  await page.waitForFunction(()=>!document.querySelector('.lb-bench'));
  const url=new URL(page.url());
  for(const k of ['seed','bench','controller','stress'])assert(!url.searchParams.has(k),k);
  await open('&bench=corridor&controller=candidate&stress=round&seed=101&view=guide');
  assert(await $('.lb-warning').isVisible());
  await click('.lb-jump');
  const cliff=await sample();
  assert(cliff.code.startsWith('px =')&&cliff.watch==='161');
  for(const condition of ['round','clean']){
    if(condition==='clean')await pick('stress','clean');
    await mode('raw');
    const branch=await page.evaluate(()=>{
      for(let i=0;i<70;i++){
        document.querySelector('.step').click();
        const choice=window.sample();
        if(choice.code.startsWith('if px >= 162.0')){
          document.querySelector('.step').click();
          return [choice.watch,window.sample().code,Number(document.querySelector('.lb-now')?.dataset.line)];
        }
      }
      throw Error('Candidate pixel branch missing');
    });
    const up=condition==='clean';
    assert.equal(branch[0],up?'True':'False');
    assert(branch[1].startsWith(up?'return [5.5':'return [-6.0'));
    assert.equal(branch[2],up?217:218);
    await click('.lb-end');checkPose(await sample());
  }
  if(!zh&&process.env.PLAY==='1'){
    // Watch ordinary 1× gallery playback at animation-frame time, without a
    // synthetic clock, forced solver calls or any preloaded trajectory.
    for(const [bench,controller,stress,seed,reward] of [
      ['lander','static','clean',102,'step_rewards'],
      ['corridor','candidate','round',101,'reward_sum'],
      ['navigation','dynamic','sticky',104,'ep_sum'],
      ['rail','candidate','ood',101,'reward_sum'],
    ]){
      await open('&bench='+bench+'&controller='+controller+'&stress='+stress+'&seed='+seed);
      const result=await page.evaluate(reward=>new Promise((resolve,reject)=>{
        const poses=[],start=performance.now();
        function frame(){
          const s=window.sample();
          if(s.done){resolve({poses,end:s});return}
          if(s.code.startsWith(reward+' +=')&&s.n!==poses.at(-1)?.n)poses.push(s);
          if(performance.now()-start>45000){reject(Error('Playback stalled at '+s.code));return}
          requestAnimationFrame(frame);
        }
        document.querySelector('.toggle').click();
        requestAnimationFrame(frame);
      }),reward);
      const nativeRun=row(bench,controller,stress,seed);
      assert.equal(result.poses.length,nativeRun.frames.length,bench+' visible reward steps');
      for(const [index,s] of result.poses.entries()){
        assert.equal(s.n,index+1,bench+' skipped a frame');
        near(Number(s.watch),nativeRun.frames[index][reward],5.1e-6);
        checkPose(s);
      }
      checkPose(result.end);
      console.log(bench,result.poses.length,'live steps and final score');
    }
  }
  await page.close();
  console.log(zh?'Chinese':'English','gallery passed');
}
try{
  await verify(false);
  await verify(true);
  console.log('Native paired canvas checks',shots,'sensor checks',readings);
  assert.equal(readings,10);
  assert.deepEqual(errors,[]);
}finally{
  if(errors.length)console.warn(errors.slice(0,8));
  await browser.close();
}
