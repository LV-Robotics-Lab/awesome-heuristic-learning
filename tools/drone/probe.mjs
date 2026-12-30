// Isolated validation worker. It knows the public module and the seeds.
// All comparisons with native trajectories happen separately in Node.
import {load} from '../../docs/lab/drone/index.js';
import {Runner} from '../../docs/lab/runner.js';
import {data} from '../../docs/lab/drone/starts.js';

function encode(array){
  const bytes=new Uint8Array(array.buffer,0,array.byteLength);
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
self.onmessage=async ({data:{method,quick}})=>{
  let task;
  try{
    task=await load({options:{rule:method},compare:true});
    const run=new Runner(task),rows=new Set(),paths=new Set(),s=task.s;
    const seeds=quick?[250000,250003,250087,701000]:Object.keys(data.starts).map(Number);
    let operations=0,breaks=0,decisions=0;
    for(const seed of seeds){
      run.reset(seed);
      const buffer=new Float32Array(41*1500);
      let jump=false;
      while(!run.done){
        const calls={};
        const before=s.tick;
        while(run.next()){
          const op=run.ops.at(-1);
          if(!op.owner||!op.value||/NaN|undefined|Infinity/.test(op.value))throw Error(JSON.stringify(op));
          rows.add(op.line);paths.add(op.owner);operations++;
          if(task.checkpoint())jump=true;
          for(const entry of op.calls||[]){
            const name=entry.path.split(' › ').at(-1);
            calls[name]=(calls[name]||0)+entry.n;
            paths.add(entry.path);
          }
          if(op.owner.endsWith(' › Pilot.route')&&!op.owner.endsWith(' › Pilot.compute_control › Pilot.route'))throw Error(op.owner);
          if(op.owner.includes('Pilot.')){
            const {at,path,view}=task.detail().drone;
            if(at&&!path.includes(at))throw Error('Breakpoint outside the executed source path '+at);
            if((at===170||at===176)&&(!(s.gates&(1<<view.choice))||method!=='live'))throw Error('Shift without an observation');
            if(at===193&&!before)throw Error('Bias appeared before a thrust observation');
            if(at)breaks++;
          }
        }
        if((calls['Pilot.__init__']||0)!==+(before===0))throw Error('Wrong initialisation count');
        for(const name of ['observations','Pilot.compute_control','Pilot.step_callback','actuate','sense']){
          if(calls[name]!==1)throw Error('Wrong call count for '+name+' '+JSON.stringify(calls));
        }
        if(calls['Pilot.route']!==2||calls.onboard!==10||calls.integrate!==10)throw Error(JSON.stringify(calls));
        if(s.tick!==before+1||s.tick!==run.count||s.sub!==10*s.tick||s.tick>1500)throw Error('Bad clocks');
        const row=[...s.pos,...s.vel,...s.quat,...s.omega,...s.rpm,...s.integral,...s.prev,...task.action,...task.aim,
          s.gates,s.poles,s.count,Number(!!s.disabled),...s.applied,...s.force];
        if(row.length!==41||!row.every(Number.isFinite))throw Error('Invalid state');
        buffer.set(row,before*41);
        decisions++;
      }
      const {exit,checkpoints}=task.detail().drone;
      postMessage({method,seed,exit,checkpoints,jump,bytes:encode(buffer.subarray(0,s.tick*41))});
    }
    const missing=task.lines.filter((_,i)=>!rows.has(i));
    postMessage({done:true,operations,breaks,decisions,missing,paths:[...paths]});
  }catch(e){postMessage({error:String(e.message),stack:e.stack})}
  finally{task?.dispose()}
};
