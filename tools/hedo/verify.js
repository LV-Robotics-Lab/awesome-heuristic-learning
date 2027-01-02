import {file,sha} from '../../docs/lab/hedo/source.js';
import {drape} from '../../docs/lab/hedo/contact.js';
const url=s=>new URL('../../docs/lab/'+s,import.meta.url).href;
const check=(ok,label)=>{if(!ok)throw Error('Mismatch · '+label)};
const result={sha};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');

async function oracle(){
  const [{loadPyodide},[,example],[,rule]]=await Promise.all([
    import('../../docs/lab/pybot/python/pyodide.mjs'),file('example.py'),file('rule.py')
  ]);
  const py=await loadPyodide({indexURL:url('pybot/python/'),packageBaseUrl:url('hlimage/wheels/')});
  await py.loadPackage('numpy',{checkIntegrity:true});
  py.FS.writeFile('example.py',example.text);
  py.FS.writeFile('rule.py',rule.text);
  return JSON.parse(py.runPython(`
import hashlib, sys, json, numpy as np
reference = []
def capture(message):
    x = sys._getframe(1).f_locals['x']
    reference.append(dict(report=message,xyz_f32=hashlib.sha256(x.astype('<f4').tobytes()).hexdigest(),lowest=float(x[:,2].min())))
exec(compile(open('example.py').read(),'example.py','exec'),{'print':capture})
json.dumps(dict(numpy=np.__version__,checkpoints=reference))`));
}

async function compare(sphere){
  const w=new Worker(url('hedo/worker.js'),{type:'module'});
  const ask=message=>new Promise((resolve,reject)=>{
    w.onmessage=({data:d})=>d.type==='error'?reject(new Error(d.why)):resolve(d);
    w.onerror=e=>reject(new Error(e.message));w.postMessage(message);
  });
  try{
    const ready=await ask({type:'boot',payload:{sphere}});
    const baseline=sphere?drape(ready.info.files['index.html'].text,false):null;
    let ops=0,updates=0;
    if(sphere)result.sphere={checkpoints:[]};
    for(let i=1;i<=150;i++){
      const {batch}=await ask({type:i===1?'start':'next',seq:1,count:128,untilCycle:true});
      const end=batch.at(-1),xyz=batch.findLast(e=>e.xyz).xyz;
      check(end.cycleEnd&&end.last===(i===150),'end step '+i);
      ops+=batch.length;
      const n=batch.filter(e=>e.pos===(sphere?252:30)).length;
      updates+=n;
      if(sphere){
        baseline.advance();
        const A=baseline.A;
        check(n===A.it&&A.lost===0&&A.split===0,'updates '+i);
        check(xyz.every((x,j)=>x===Math.fround(A.x[j])),'xyz '+i);
        check(end.contacts.length===A.load.filter((x,j)=>j%2===0&&x>0).length,'loads '+i);
        if(i%30===0)result.sphere.checkpoints.push({step:i,iterations:A.it,contacts:end.contacts.length,
          residual:A.res,lowest:Math.min(...A.x.filter((x,j)=>j%3===1)),xyz_f32:await digest(xyz.buffer)});
      }else{
        check(n===10,'iterations '+i);
        if(i%30===0){
          const ref=result.hang.checkpoints[i/30-1];
          check(ref.report===end.report,'report '+i);
          check(ref.xyz_f32===await digest(xyz.buffer),'xyz '+i);
        }
      }
      if(i%30===0)postMessage({status:(sphere?'Contact':'Suspended')+' · '+i+' / 150'});
    }
    Object.assign(sphere?result.sphere:result.hang,{ops,updates});
  }finally{w.terminate()}
}
try{
  postMessage({status:'Running original example.py'});
  result.hang=await oracle();
  await compare(false);await compare(true);
  postMessage({result});
}catch(e){postMessage({why:String(e)})}
