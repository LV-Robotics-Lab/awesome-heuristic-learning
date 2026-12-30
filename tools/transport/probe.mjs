// The simulation worker receives only reset coordinates, source and the
// selected trial. Native traces never enter this origin or this worker.
import {load} from '../../docs/lab/transport/index.js';
import {Runner} from '../../docs/lab/runner.js';
import {panels} from '../../docs/lab/transport/settings.js';
const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');

self.onmessage=async ({data:{method,local,quick}})=>{
  let machine;
  try{
    const hold=method==='hold';
    machine=await load({compare:true,options:{task:'50',layout:1,revision:method,shift:'study',local}});
    const runner=new Runner(machine),fleet=machine.fleet,rows=new Set(),paths=new Set();
    const stride=30*1901,buffer=new Float32Array(stride*128);
    let n=0,first=0;
    for(const shift of quick?['study']:['study','mass']){
      for(const [task,{seeds}] of Object.entries(panels)){
        for(const [k,seed] of seeds.entries()){
          if(quick&&seed!==7201)continue;
          const mass=shift==='study'?Number(task):120-Number(task);
          const layout=128*k+1;
          runner.reset({task,layout,revision:method,shift,local});
          buffer.fill(0);
          for(let i=0;i<128;i++)buffer.set(fleet.worlds[i].state,i*stride);
          for(let t=0;t<1900;t++){
            const calls={},source=[];
            while(runner.next()){
              const op=runner.ops.at(-1);
              if(!op.owner||!op.value||/NaN|undefined|Infinity/.test(op.value))throw Error('Bad operation '+JSON.stringify(op));
              rows.add(op.line);
              paths.add(op.owner);
              for(const {path,n} of op.calls||[]){
                paths.add(path);
                const fn=path.split(' › ').at(-1);
                calls[fn]=(calls[fn]||0)+n;
              }
              if(t===0||t===1){
                const state=machine.detail().transport;
                if(state.at){
                  if(!state.path.includes(state.at))throw Error('Missing executed line '+state.at);
                  source.push(state.at);
                }
              }
              if(method==='hold'&&t===0&&op.owner.endsWith(' › turn')&&!op.owner.includes(' › Team.act › '))throw Error(op.owner);
              if(op.owner.endsWith(' › hermite')&&!op.owner.includes(' › dribble › get_action › '))throw Error(op.owner);
              n++;
            }
            for(const name of ['observations','actuate','pairs','broad','contacts','integrate','measure'])
              if(calls[name]!==1)throw Error(name+' '+JSON.stringify(calls));
            if(hold?(calls['Team.act']!==1||calls.turn!==4):
              (calls['HeuristicPolicy.compute_action']!==1||calls.dribble!==1||calls.get_start_vel!==1||calls.get_action!==1||calls.hermite!==2||calls.nPr!==8))
              throw Error('Wrong call count '+JSON.stringify(calls));
            if(t<2){
              if(hold?(source.includes(49)!==(t===0)||source.filter(x=>x===56).length!==4):
                (source.filter(x=>x===247).length!==2||source.filter(x=>x===267).length!==2))
                throw Error('Source branches '+JSON.stringify(source));
            }
            if(t+1!==fleet.clock||runner.done!==(t===1899))throw Error('Wrong horizon');
            if(!t&&fleet.worlds[0].mass!==mass)throw Error('Wrong box mass');
            for(let i=0;i<128;i++){
              const w=fleet.worlds[i],j=i*stride+(t+1)*30;
              buffer.set(w.action,j-10);buffer.set(w.state,j);
              buffer[j+28]=w.progress;buffer[j+29]=+w.done;
            }
          }
          for(let i=0;i<buffer.length;i++)if(buffer[i]===0)buffer[i]=0;
          const digests=[];
          for(let i=0;i<128;i++)digests.push(await hash(buffer.subarray(i*stride,(i+1)*stride)));
          first+=machine.detail().transport.first!==null;
          postMessage({shift,mass,seed,method,digests,scores:fleet.scores});
        }
      }
    }
    const missing=machine.lines.filter((_,i)=>!rows.has(i));
    postMessage({done:true,missing,operations:n,paths:[...paths],first});
  }catch(e){postMessage({error:String(e.message),stack:e.stack})}
  finally{machine?.dispose()}
};
