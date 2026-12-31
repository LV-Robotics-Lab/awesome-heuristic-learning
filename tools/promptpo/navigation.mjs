// Verify the neighbouring MuJoCo selector after adding the six pairs.
import assert from 'node:assert/strict';
import {launch} from './server.mjs';

const entries=[['envpool','double'],['envpool','reach'],['envpool','hopper'],
  ['envpool','swim'],['kori-locomotion','swim'],['ant','ant'],['envpool','cheetah']];
await launch('.',async(page,base,browser)=>{
  const report={browser,views:[],routes:[]};
  const failures=[];
  for(const lang of ['en','zh']){
    await page.goto(base+'/?lang='+lang+'&control=double#envpool');
    await page.waitForSelector('.pool-policy');
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [320,350,370,390,410,450,500,550,570,720,850,890,980,1070,1140,1190,1230,1500]){
      await page.setViewportSize({width,height:940});
      const outcome=await page.evaluate(async({entries,lang})=>{
        const {sceneMenu}=await import('/lab/envpool/controls.js');
        const root=document.querySelector('.stage-head:has(.pool-scene)');
        const header=root.cloneNode(true),w=root.clientWidth;
        const t=(a,b)=>lang==='zh'?b:a;
        const issues=[];
        root.replaceWith(header);
        for(const [id,key] of entries){
          const {head}=sceneMenu(id,new URLSearchParams({control:key}),t,()=>'<svg width="14" height="14"></svg>');
          header.innerHTML=head+'<span class="elapsed">50.00 s</span>';
          const base=header.getBoundingClientRect();
          const options=Array.from(header.querySelectorAll('.pool-policy option'),x=>x.value);
          if(!options.includes('pp1')||!options.includes('pp5'))throw Error(id+' '+key+' '+options);
          const nodes=Array.from(header.querySelectorAll('label select,.push,.elapsed'));
          const rects=nodes.map(x=>x.getBoundingClientRect());
          for(let i=0;i<nodes.length;i++){
            const a=rects[i];
            const label=i=>nodes[i].closest('label')?.className||nodes[i].className;
            if(a.left<base.left-.5||a.right>base.right+.5||a.width<30)issues.push([id,key,'boundary',label(i),Math.round(a.left-base.left),Math.round(a.right-base.left)]);
            for(let j=i+1;j<nodes.length;j++){
              const b=rects[j],dx=Math.min(b.right,a.right)-Math.max(b.left,a.left);
              if(dx>.5&&Math.min(b.bottom,a.bottom)-Math.max(b.top,a.top)>.5)issues.push([id,key,'overlap',label(i),label(j),Math.round(dx)]);
            }
          }
        }
        header.replaceWith(root);
        return {issues,w};
      },{entries,lang});
      report.views.push([lang,width,outcome.w]);
      if(outcome.issues.length)failures.push([lang,width,outcome.w,outcome.issues]);
    }
  }
  if(failures.length)console.error(JSON.stringify(failures));
  assert.equal(failures.length,0);
  for(const [id,key] of entries){
    await page.goto(base+'/?control='+key+'#'+id);
    await page.waitForSelector('.pool-policy');
    await page.selectOption('.pool-policy select','pp5');
    await page.waitForSelector('.bench.promptpo[data-task="'+key+'"][data-rep="5"]');
    assert.equal(new URL(page.url()).hash,'#promptpo');
    report.routes.push([id,key]);
  }
  console.log(JSON.stringify(report,null,2));
});
