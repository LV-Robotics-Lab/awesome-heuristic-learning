// Test-only instrumentation. Keep the generated .raw and .json files outside
// the site. Every action below comes from a new closed-loop browser run.
import {start,physics} from '../nero/chrome.mjs';
import {readFileSync,mkdirSync,openSync,writeSync,closeSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [url,output,...keys]=process.argv.slice(2);
if(!output||!keys.length||!['127.0.0.1','localhost'].includes(new URL(url).hostname))
  throw Error('Usage: node tools/nerone/witness.mjs http://127.0.0.1:4314/ SCRATCH film handle-8');
mkdirSync(output,{recursive:true});
const synchronous=readFileSync(new URL('./direct.py',import.meta.url),'utf8');
const browser=await start();
try{
  for(const tag of keys){
    if(!/^((?:count|legacy)\.)?([a-z]+)(-\d+)?$/.test(tag))throw Error('Scene ID');
    const key=tag.replace(/^(count|legacy)\./,''),rule=tag.startsWith('count.')?2:tag.startsWith('legacy.')?0:13;
    const page=await browser.newPage();
    await page.route('**/one-observe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto(new URL('one-observe.html',url).href);
    const report=await page.evaluate(async({loader,key,rule,synchronous})=>{
      const {world}=await import('./lab/nerone/world.js');
      const {bind}=await import('./lab/nerone/controller.js');
      const {runtime}=await import('./lab/jepa2265/source.js');
      const {fixed}=await import('./lab/jepa2265/simulation.js');
      const {fixtures}=await import('./lab/nerone/fixtures.js');
      const {audit}=await import('./lab/nerone/audit.js');
      const signal=new AbortController().signal;
      const mj=await (0,eval)('('+loader+')')();
      const py=await runtime(['numpy','scipy']);
      const source=rule===0?await fixed('./lab/nero/policy.py.txt',
        '4bdbc9e1ce235ea569d1a0a88a63c5fd796094741d9a9e261bcc1717832b210f',signal):
        await fixed('./lab/nerone/one.py.txt',fixtures.sha,signal);
      const rawSource=rule===2?source.replace('s=lambda n,r:min(r*r/~n)','s=lambda n,r:min(n)'):source;
      const shim=await fixed('./lab/nerone/bridge.py','78c2abd409b0c7dff10aeb08e27eb933371464de986b8d062db7f01ebd6993bc',signal);
      const prefix=shim.slice(0,shim.indexOf('def owner():'));
      py.FS.writeFile('/nero_policy.py',rawSource);
      py.runPython(prefix+synchronous);
      const start=py.globals.get('prepare'),next=py.globals.get('execute');
      const policy={start,next,destroy(){start.destroy();next.destroy()}};
      const sim=await world(mj,key,signal),program=bind(mj,sim,policy);
      const {model:m,data:d,spec}=sim;
      const arrays=[],packet=[],votes=[],phases=[],marks=[[0,'settle',[],0,0]];
      let bytes=0;
      function store(data){
        arrays.push(new Blob([data]));
        const start=bytes;bytes+=data.byteLength;return [start,data.length];
      }
      function save(view,type){
        const p=view.getBuffer(type);
        try{return store(p.data)}finally{p.release()}
      }
      // For the desk only, capture the geometry used by the camera's latest
      // forward pass and its pre-noise depth. These have no policy outputs.
      const compareEye=key==='film'&&rule===13;
      const shutter=compareEye?[d.qpos.slice(),d.qpos.slice()]:null;
      if(compareEye){
        const sense=globalThis.nero_depth;
        globalThis.nero_depth=(path,detail)=>{
          const result=sense(path,detail);
          if(!detail){
            const pose=shutter[(sim.step-1)&1];
            program.scan.sensor=store(result[0]);
            program.scan.pose=Array.from(pose);
          }
          return result;
        };
      }
      const image=globalThis.nero_image,begin=globalThis.nero_begin,phase=globalThis.nero_phase;
      globalThis.nero_image=v=>{
        const a=program.scan;
        packet.push({step:sim.step,detail:a.detail,pose:a.pose,sensor:a.sensor,pos:[...a.pos],rot:[...a.rot],depth:save(v,'f64')});
        return image(v);
      };
      globalThis.nero_begin=(v,s)=>{
        votes.push({step:sim.step,pixels:save(v,'u32'),info:JSON.parse(s)});
        return begin(v,s);
      };
      globalThis.nero_phase=s=>{phases.push([sim.step,s]);return phase(s)};
      const body=Array.from({length:m.nbody},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,i)||'');
      const geom=Array.from({length:m.ngeom},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i)||'');
      const links=Array.from(m.geom_bodyid,b=>b>1&&b<14);
      const raw=new mj.DoubleBuffer(6);
      const nq=m.nq;
      const poses=[d.qpos.slice()],ticks=[];
      const slab=16384,cols=20;
      let work,peak=0,tap=0,lastTime=0;
      const pairs=new Set();
      function record(d,step){
        if(shutter)shutter[step&1].set(d.qpos);
        const offset=((step-1)%slab)*cols;
        if(!offset){
          work=new Float64Array(slab*cols);
          ticks.push(work);
        }
        work.set(d.ctrl,offset);work.set(d.qpos.subarray(0,9),offset+9);
        if(d.ncon){
          const contacts=d.contact;
          try{
            for(let j=0;j<d.ncon;j++){
              const c=contacts.get(j);
              try{
                peak=Math.max(peak,-c.dist);
                let a=c.geom1,b=c.geom2;
                if(!links[a]){if(!links[b])continue;[a,b]=[b,a]}
                const link=geom[a]||body[m.geom_bodyid[a]];
                const target=b>=0?body[m.geom_bodyid[b]].split(':')[0]:
                  spec.objects.find(o=>o.flex===Math.max(...c.flex))?.name;
                const hit=target==='world'?geom[b]||target:target;
                pairs.add(link+'\t'+hit);
                tap=Math.max(tap,-c.dist);
                const side=spec.pads.indexOf(a);
                if(side>=0&&c.efc_address>=0&&program.current?.name===hit){
                  // The public observer reads the elliptic row. This second
                  // measurement uses MuJoCo's 6-D contact wrench API instead.
                  mj.mj_contactForce(m,d,j,raw);
                  const i=offset+18+side;
                  work[i]=Math.fround(work[i]+Math.max(0,raw.GetView()[0]));
                }
              }finally{c.delete()}
            }
          }finally{contacts.delete()}
        }
        if(step%20===0){
          marks.push([step,program.phase,[...pairs].sort().map(k=>k.split('\t')),peak,tap]);
          pairs.clear();peak=tap=0;
          poses.push(d.qpos.slice());
        }
        lastTime=step;
      }
      const inspect=sim.inspect;
      sim.inspect=fn=>inspect(fn&&(function(d,n){fn(d,n);record(d,n)}));
      program.reset();
      const check=audit(mj,sim,program);
      while(program.next()){}
      const stop=sim.step;
      sim.tick(null,check.settle()-sim.step);
      if(lastTime!==sim.step)throw Error('Missing final sample');
      const stats=check.result();
      const frames=new Float64Array(poses.length*nq);
      poses.forEach((v,i)=>frames.set(v,i*nq));
      const history=new Float64Array(lastTime*cols);
      ticks.forEach((v,i)=>history.set(v.subarray(0,Math.min(slab,lastTime-i*slab)*cols),i*slab*cols));
      const result={key,rule,nq,focal:spec.focal,stats,stop,events:program.events,marks,
        packet,votes,phases,frames:store(frames),history:store(history),bytes};
      window.witness=new Blob(arrays);
      raw.delete();check.destroy();program.destroy();sim.destroy();
      return result;
    },{loader:physics.toString(),key,rule,synchronous});
    // Send only to this Playwright process. No HTTP upload.
    const fd=openSync(join(output,tag+'.raw'),'w');
    try{
      for(let pos=0;pos<report.bytes;pos+=2**20){
        const piece=await page.evaluate(async at=>{
          const raw=new Uint8Array(await window.witness.slice(at,at+2**20).arrayBuffer());
          if(raw.toBase64)return raw.toBase64();
          let s='';
          for(let i=0;i<raw.length;i+=16384)s+=String.fromCharCode(...raw.subarray(i,i+16384));
          return btoa(s);
        },pos);
        writeSync(fd,Buffer.from(piece,'base64'));
      }
    }finally{closeSync(fd)}
    writeFileSync(join(output,tag+'.json'),JSON.stringify(report)+'\n');
    await page.close();
    console.log(tag,report.stats.first,report.stats.inside,report.packet.length,report.bytes);
  }
}finally{await browser.close()}
