import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launch,site} from './context.mjs';

const fixtures=JSON.parse(execFileSync(process.env.PYTHON||'python3',['-IB',
  fileURLToPath(new URL('./branch.py',import.meta.url))],{encoding:'utf8'}));
const {browser,page,errors}=await launch();
try{
  await page.goto(new URL('lab/classic-golf/release.json',site).href);
  for(const name of ['site','312']){
    await page.evaluate(version=>{
      window.worker?.terminate();
      const w=window.worker=new Worker('/lab/classic-golf/worker.js?golfPy='+version,{type:'module'});
      let id=0;
      window.a=q=>new Promise((resolve,reject)=>{
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data})=>{
          if(data.stage)return;
          if(data.error)reject(Error(data.error));else resolve(data.reply);
        };
        w.postMessage({id:++id,command:q});
      });
    },name);
    for(const {normal,changed,...args} of fixtures){
      const answer=await page.evaluate(async({task,seed,n,at,chosen})=>{
        const a=window.a;
        await a({kind:'reset',task,seed});
        let t=0;
        while(t<at){
          const k=Math.min(at-t,40);
          const packet=await a({kind:'advance',budget:k*3});
          if(packet.length!==3*k)throw Error('prefix');
          t+=k;
        }
        const q={kind:'probe',step:t,value:chosen,n};
        const first=await a(q);
        const steps=(await a({kind:'advance',budget:n*3})).filter(x=>x.kind==='step');
        if(!steps.every((x,i)=>x.state.every((v,j)=>v===first.normal[i][0][j])))
          throw Error('probe affected live run');
        const second=await a(q);
        if(JSON.stringify(second)!==JSON.stringify(first))throw Error('rewound trial differs');
        return first;
      },args);
      let max=0;
      for(const [k,path] of Object.entries({normal,changed})){
        assert.equal(path.length,answer[k].length);
        for(const [i,step] of path.entries()){
          const actual=answer[k][i];
          assert.deepEqual(actual.slice(-2),step.slice(-2));
          max=Math.max(max,...[...step[0],...step.slice(1,3)].map((x,j)=>
            Math.abs(x-[...actual[0],...actual.slice(1,3)][j])));
        }
      }
      console.log(name,args.task,normal.length,changed.length,max);
      assert(max<1e-4);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
