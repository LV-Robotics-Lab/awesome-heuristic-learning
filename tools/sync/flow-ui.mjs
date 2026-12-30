// Observe the actual worker channel and both live Canvas 2D outputs. Repaint
// the chosen operation into a separate canvas from the worker's raw fields.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4348/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-accelerated-2d-canvas']});
try{
  const p=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const issues=[];
  p.on('pageerror',e=>issues.push(e.message));
  await p.addInitScript(()=>{
    const Native=Worker;
    window.Worker=class extends Native{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(!data?.event||!data?.fields)return;
          window.snapshot=data;
          if(window.resumeTest)queueMicrotask(()=>setTimeout(window.resumeTest,0));
        });
      }
    };
  });
  for(const lang of ['en','zh'])for(const fluid of ['sloshing','vortex']){
    await p.goto('about:blank');
    await p.setViewportSize({width:lang==='en'?1440:320,height:940});
    const url=new URL('?lang='+lang+'&fluid='+fluid+'#flow',base);
    await p.goto(url.href,{waitUntil:'domcontentloaded'});
    await p.locator('.mx .step:enabled').waitFor();
    const report=await p.evaluate(async({fluid,lang})=>{
      const {drawControl}=await import(new URL('lab/flow/scenes.js',location.href));
      const q=s=>document.querySelector('.mx '+s),all=s=>[...document.querySelectorAll('.mx '+s)];
      const next=()=>new Promise((resolve,reject)=>{
        const guard=setTimeout(()=>reject(Error('No response to Step')),15000);
        window.resumeTest=()=>{clearTimeout(guard);window.resumeTest=null;resolve(window.snapshot)};
        q('.step').click();
      });
      const state=()=>window.snapshot,canvases=all('.mx-tank canvas');
      const compare=document.createElement('canvas');
      compare.width=compare.height=640;
      compare.hidden=true;document.body.append(compare);
      const render=drawControl(compare,fluid);
      const pixels=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
      const slosh=fluid==='sloshing',limit=slosh?11:49;
      const command=slosh?8:5,done=slosh?10:6;
      let visits=0,draws=0,actions=0,distinct=0;
      const need=(ok,label)=>{if(!ok)throw Error([lang,fluid,visits,state().event.line,label].join(' '))};
      while(actions<limit){
        const prev=state(),s=await next();
        visits++;
        const {line,value}=s.event,pending=line===command;
        need(+q('.listing .on b').textContent===line+1,'highlighted statement');
        need(+q('.exec-bar').dataset.operations===s.execution.ops.length,'operation count');
        need(+q('.mx-read b').textContent.replace(/\D/g,'')===line+1,'watcher');
        need(/^(Next |待执行 )/.test(q('.mx-read output').textContent)===pending,'pending label');
        if(pending){
          const meter=q('.mx-read');
          need(meter.scrollWidth<=meter.clientWidth+1,'watcher too wide');
          need(s.updates===prev.updates,'no water movement on a command');
          if(slosh&&Math.abs(value-s.fields[0].u)>.03)distinct++;
        }
        if(!slosh){
          const hot=all('.mx-knot').flatMap((n,i)=>n.classList.contains('hot')?[i]:[]);
          const expected=line>=4?Math.floor(s.t/47):-1;
          need(expected<0?hot.length===0:hot.length===2&&hot[0]===expected&&hot[1]===expected+1,'phase interval');
        }
        if(slosh||actions<3||actions>=46){
          for(const [i,field] of s.fields.entries()){
            render(pending&&slosh&&!i?{...field,u:value}:field);
            const actual=pixels(canvases[i]),expected=pixels(compare);
            need(actual.length===expected.length,'canvas dimensions');
            for(let k=0;k<actual.length;k++)if(actual[k]!==expected[k]){
              need(false,'field '+i+' pixel '+[k%640,Math.floor(k/640)]+
                ' '+actual[k].toString(16)+' != '+expected[k].toString(16));
            }
            draws++;
          }
        }
        if(visits===4){
          const held=canvases[0].toDataURL();
          q('.statement').click();
          need(/^(Inspect|查看)/.test(q('.mx-read b').textContent),'inspection');
          need(+q('.listing .on b').textContent===line+1,'inspection changed execution');
          need(held===canvases[0].toDataURL(),'inspection moved canvas');
        }
        if(line===done)actions++;
      }
      if(slosh)need(state().done&&state().fields[0].limit&&distinct>0,'height stop and changed action');
      return {visits,actions,draws,distinct};
    },{fluid,lang});
    console.log(lang,fluid,report);
  }
  assert.deepEqual(issues,[]);
}finally{await browser.close()}
