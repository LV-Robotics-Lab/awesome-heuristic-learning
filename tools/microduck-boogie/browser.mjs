import {browserRun} from './serve.mjs';
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const seed=+(process.argv[2]||200000),n=+(process.argv[3]||2);
const modes=(process.argv[4]||'normal,hard,blind').split(',');
const out=process.argv[5];
const snapshots=JSON.parse(readFileSync(new URL('./first.json',import.meta.url),'utf8'));
assert(seed>=200000&&seed+n<=200400&&n>=1&&Number.isInteger(n));
if(out)writeFileSync(out,'seed,mode,native,browser,native_fall,browser_fall\n');
await browserRun(async(page,base,version)=>{
  const report=await page.evaluate(async base=>{
    const src=`
      let test;
      const ensure=(x,k)=>{if(!x)throw Error('Invalid '+k)};
      function visit(frame,mode){
        const {visits:v,poses,action,tick,ctrl}=frame;
        const order=['sense',...(mode==='blind'?['blind']:[]),'symbol','column','bytes','pose','ankle','hip',
          'hipL','hipR','ankleL','ankleR','head','command','target',...Array(4).fill(['delay','torque','step']).flat(),'fall'];
        ensure(v.length===order.length&&v.every((r,i)=>r[0]===order[i]),'trace order');
        ensure(v[0][3].length===61&&v[0][2]===tick-1,'input');
        ensure(action.length===14&&poses.length===5,'shape');
        const d=Object.fromEntries(v.map(([op,pose,...args])=>[op,args]));
        const bytes=test.source['boogie.py'].split('b"').slice(1).map(x=>x.split('"')[0]);
        const symbol=bytes[1].charCodeAt(Math.floor((tick-1)/12)%32),col=symbol%5;
        ensure(d.symbol[0]===symbol&&d.column[0]===col,'packed order');
        ensure(d.bytes[0].length===10&&d.bytes[0].every((b,i)=>b===bytes[0].charCodeAt(col+5*i)),'pose bytes');
        ensure(d.pose[0].every((x,i)=>x===d.bytes[0][i]/25-3),'decoded pose');
        if(mode==='blind')ensure(d.blind[0].every(x=>x===0)&&!d.ankle[0]&&!d.hip[0],'blind');
        ensure(d.target[0].length===14&&d.target[1].length===15&&d.target[1][9]===0,'mouth and positions');
        let sub=0;
        for(const [op,pose,k,value,target] of v){
          if(op==='step'){
            sub++;
            ensure(sub===k&&value===poses[sub].t,'step timestamp');
            ensure(Math.abs(value-((tick-1)*4+k)*.005)<2e-11,'clock');
          }
          if(op==='delay')ensure(k===sub+1&&value>=3&&value<=6&&target.length===15,'servo delay');
          if(op==='torque')ensure(k===sub+1&&value.length===15&&target.length===15,'motor');
          ensure(pose===sub,'visit and robot pose');
        }
        ensure(sub===4&&ctrl.every((x,i)=>x===d.torque[1][i]),'actuation');
        ensure(frame.fell===(frame.z<.05||frame.up<.6),'survival');
        ensure(frame.done===(frame.fell||frame.tick===1152),'completion');
      }
      onmessage=async e=>{
        try{
          if(!test){
            const {engine}=await import('${base}/lab/microduck-boogie/engine.js');
            const {files}=await import('${base}/lab/microduck-repair/assets.js');
            const m=new Map();
            for(const name of files)m.set(name,await (await fetch('${base}/assets/'+name)).arrayBuffer());
            test=await engine(m);
            postMessage({ready:true,assets:files.length});return;
          }
          const {seed,mode,diagnostic}=e.data;
          const t=performance.now();
          const init=test.reset(seed,mode);
          ensure(init.scene===(seed%2?'scene_backlash.xml':'scene.xml'),'gear model');
          let first=null,tail,match=true;
          if(diagnostic){
            // Exactly the same per-tick interface as the interactive player.
            do{
              tail=test.advance(1,true);
              visit(tail,mode);
              if(!first)first={sensors:tail.visits[0][3],action:tail.action,qpos:tail.qpos,ctrl:tail.ctrl};
            }while(!tail.done);
            test.reset(seed,mode);
            const plain=test.advance(1152,false);
            match=JSON.stringify(tail.qpos)===JSON.stringify(plain.qpos)&&tail.tick===plain.tick&&tail.fell===plain.fell;
          }else{
            // Same probes and dynamics, only serialize the final control tick.
            tail=test.advance(1152,true);
            visit(tail,mode);
          }
          postMessage({tick:tail.tick,fall:tail.fell,composed:match,elapsed:Math.round(performance.now()-t),first});
        }catch(e){postMessage({error:e.stack||e.message})}
      }
    `;
    const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});
    window.test=msg=>new Promise((resolve,reject)=>{
      w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      w.onerror=e=>reject(Error(e.message));
      w.postMessage(msg);
    });
    return window.test({});
  },base);
  console.log(version,report);
  const maxima={};
  for(const mode of modes){
    const results=readFileSync(new URL('./'+mode+'.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
    let matches=0,passes=0;
    for(let i=0;i<n;i++){
      const row=results[seed+i-200000].split(',');
      assert.equal(+row[0],seed+i);assert.equal(row[1],mode);
      const result=await page.evaluate(v=>window.test(v),{seed:seed+i,mode,diagnostic:i<2});
      assert(result.composed,'Instrumentation changed the state');
      const reference=snapshots[seed+i+'.'+mode];
      if(result.first&&reference){
        for(const [key,expected] of Object.entries(reference)){
          const actual=result.first[key];
          assert.equal(actual.length,expected.length);
          const error=Math.max(...actual.map((x,j)=>Math.abs(x-expected[j])));
          maxima[key]=Math.max(error,maxima[key]||0);
          assert(error<1e-9,'First step mismatch '+key+' '+error);
        }
        console.log('first tick',seed+i,mode,maxima);
      }
      matches+=Number(+row[3]===+!result.fall);passes+=+!result.fall;
      console.log(seed+i,mode,result.tick,result.fall,+row[3],result.elapsed);
      if(out)appendFileSync(out,[seed+i,mode,row[3],+!result.fall,row[2],result.fall?result.tick-1:''].join(',')+'\n');
    }
    console.log('Summary',mode,passes,'of',n,'matched',matches);
  }
  console.log('Maximum absolute error on native first steps',maxima);
});
