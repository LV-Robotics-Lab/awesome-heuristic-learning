// Exercise the real page. Compare each highlighted operation to a fresh
// independent generator, and read transforms as the browser draws the scene.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,args:[
  '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
const base=process.argv[2]||'http://127.0.0.1:4348/';
const issues=[];
try{
  const p=await browser.newPage({viewport:{width:1420,height:915},reducedMotion:'reduce'});
  p.on('pageerror',e=>issues.push(e.message));
  await p.goto(new URL('?calls=1&env=acro&policy=tree#classic',base).href,{waitUntil:'domcontentloaded'});
  await p.locator('.classic canvas').waitFor({timeout:60000});
  await p.locator('.exec-bar[data-cycle="0"]').waitFor();
  const report=await p.evaluate(async()=>{
    const root=new URL('lab/',location.href);
    const get=path=>import(new URL(path+'.js',root));
    const [THREE,{Runner},{nested},{simulate},{tick},{boxEngine,tickBox,isBox},{original}]=await Promise.all([
      'vendor/three.module.min','runner','calls','classic/dynamics','classic/policy','classic/box/index','upstream'
    ].map(get));
    const tree=JSON.parse(new TextDecoder().decode(await original({
      signal:new AbortController().signal,repo:'Trinkle23897/learning-beyond-gradients',sha:'7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15',
      file:'hl-acrobot_tree_policy.json.txt',path:'heuristic_learning/results/acrobot_tree_policy.json',
      digest:'cd1531533b1ab8ed0630e23f41e17caac74e28c25158fc90569d291ac9e713ac'})));
    const box=await boxEngine();
    const q=s=>document.querySelector(s);
    const [envPick,policy,seed]=document.querySelectorAll('.cl-controls select');
    const set=(s,id)=>{s.value=id;s.dispatchEvent(new Event('change'))};
    const near=(a,b)=>Math.abs(a-b)<1e-8;
    const groups=[],shapes=[];
    const after=THREE.Scene.prototype.onAfterRender;
    THREE.Scene.prototype.onAfterRender=function(...args){
      if(args[0].domElement===q('.classic canvas')){
        groups.length=0;
        this.traverse(o=>{if(o.isGroup)groups.push(o)});
      }
      return after.apply(this,args);
    };
    const ctx=CanvasRenderingContext2D.prototype,rot=ctx.rotate,move=ctx.translate;
    ctx.translate=function(x,y){this.anchor=[x,y];return move.call(this,x,y)};
    ctx.rotate=function(a){
      if(this.canvas===q('.classic canvas')&&this.anchor)shapes.push([...this.anchor,a]);
      return rot.call(this,a);
    };
    const report=[];
    for(const key of ['mountain','cart','acro','walker','lunar']){
      set(envPick,key);
      const reset=isBox(key)?null:await (await fetch(new URL('classic/'+key+'-resets.json',root))).json();
      for(const option of [...policy.options]){
        const variant=option.value;
        set(policy,variant);set(seed,'1000');
        const env=isBox(key)?box.reset(key,variant,0):simulate(key,reset[0]);
        const lines=[...document.querySelectorAll('.bench .statement')];
        const run=new Runner({lines,tick:()=>isBox(key)?nested('tickBox',tickBox(env,variant)):tick(env,variant,tree)});
        let pending=0,transforms=0,ops=0;
        const need=(ok,detail)=>{if(!ok)throw Error([key,variant,ops,detail].join(' '))};
        need(q('.exec-bar').dataset.cycle==='0','reset trace');
        while(env.steps<3){
          const before=env.steps;
          run.step();
          const op=run.ops.at(-1);
          groups.length=0;shapes.length=0;
          q('.bench .step').click();ops++;
          need(lines[op.line]?.parentNode.classList.contains('on'),'highlighted L'+(op.line+1));
          need(q('.watch output').textContent===op.value,'watch '+op.value);
          need(parseInt(q('.stage-head .elapsed').textContent)===env.steps,'elapsed');
          const bar=q('.exec-bar').dataset;
          need(+bar.cycle===run.sequence&&+bar.operations===run.ops.length,'operation count');
          const paths=q('.exec-list li:last-child button').textContent;
          need(paths.includes('env.step')===(env.steps>before),'env.step '+paths);
          const legend=q('.cl-legend b').textContent;
          need(/^(Next|待执行)/.test(legend)===(env.pending!=null),'pending '+legend);
          pending+=Number(env.pending!=null);
          const [x,y,a]=env.state;
          if(key==='mountain'){
            need(groups.some(o=>near(o.position.x,5*(x+.3))&&near(o.position.y,3.5*(.45*Math.sin(3*x)+.55)+.012)&&
              near(o.rotation.z,Math.atan(.945*Math.cos(3*x)))),'car pose');transforms++;
          }else if(key==='cart'){
            need(groups.some(o=>near(o.position.x,x)&&o.children.some(c=>near(c.rotation.z,-a))),'cart and lever');transforms+=2;
          }else if(key==='acro'){
            need(groups.some(o=>near(o.rotation.z,x)&&o.children.some(c=>near(c.rotation.z,y))),'shoulder and elbow');transforms+=2;
          }else{
            for(let i=0;i<(key==='lunar'?3:5);i++){
              need(shapes.some(v=>v.every((n,j)=>near(n,env.pose[3*i+j]))),'Box2D pose '+i);transforms++;
            }
          }
        }
        if(key!=='walker')need(pending===3,'uncommitted actions');
        report.push({key,variant,ops,pending,transforms});
      }
    }
    box.dispose();
    return report;
  });
  assert.equal(report.length,15);
  assert.deepEqual(issues,[]);
  console.table(report);
  const count=key=>report.reduce((n,row)=>n+row[key],0);
  console.log('Operations',count('ops'),'pending actions',count('pending'),'transforms',count('transforms'));
}finally{await browser.close()}
