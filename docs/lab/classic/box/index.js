import {verified} from '../../upstream.js';
import {loadBox,simulateBox} from './physics.js?v=walk1';
import {comparison,streamAt} from './timing.js';
import {trials} from './parameters.js';
export {boxProgram,boxOptions} from './program.js';
export {boxStudio} from './stage.js?v=pair1';
export {tickBox} from './policy.js?v=paths';

export const isBox=k=>k==='lunar'||k==='walker';
export const lineFor=(k,id)=>trials[k][id].line;
async function bytes(file,digest,signal){
  const reply=await fetch(new URL(file,import.meta.url),{signal});
  if(!reply.ok)throw Error('Missing '+file);
  return verified(await reply.arrayBuffer(),digest);
}

export async function boxEngine(signal){
  const [[kernel,second],starts,streams,order]=await Promise.all([
    bytes('world.wasm','52e0529ad2353f75d5d9e9bd0241b311d9f013a50c3d6145f147771562357259',signal).then(b=>Promise.all([loadBox(b),loadBox(b)])),
    bytes('starts.bin','c5811e7040a5a7c92eb12a5936c42d3ed8bd2d34a8007ba342a0c7128543ffae',signal),
    bytes('seeds.json','7653e3631fe04165a7ed44c19e4fe2f1c845591e25e604cfff2efe26244d64be',signal)
      .then(b=>JSON.parse(new TextDecoder().decode(b))),
    bytes('order.bin','bf730b2a896b5ce1398abc62cc2c1fbb5ffd69fc5cf30a7d2a4d21dce958b48d',signal)
      .then(b=>new Uint16Array(b))
  ]);
  return {
    reset(key,id,i){
      let slots;
      if(key==='walker'&&i){
        // Each of the 49 subsequent starts inherits a different ordering
        // of empty collision slots. The first starts in a fresh world.
        const idx=Object.keys(trials.walker).sort().indexOf(id);
        const k=(idx*49+i-1)*407;
        slots=order.subarray(k,k+407);
      }
      return simulateBox(kernel,key,streams[i],slots);
    },
    pair(seed,variant){return comparison([kernel,second],streamAt(starts,seed),variant,seed)},
    dispose(){kernel.dispose();second.dispose()}
  };
}
export function meters(env,t){
  const [x,y,a]=env.pose;
  const score=[t('Return','得分'),env.score.toFixed(2)];
  if(env.key==='lunar')return [
    [t('Offset','偏移'),(x-10).toFixed(2)+' m'],
    [t('Tilt','倾角'),(a*180/Math.PI).toFixed(1)+'°'],score
  ];
  return [[t('Travel','前进'),(x-(env.x0??14/3)).toFixed(2)+' m'],
    [t('Tilt','倾角'),(a*180/Math.PI).toFixed(1)+'°'],score];
}
export function legend(env,id,t,reading,force,notice){
  const lunar=env.key==='lunar',state=env.state;
  if(lunar){
    reading.textContent=t('Feet down ','支腿触地 ')+(state[6]+state[7])+'/2';
    const names=[t('Coast','关机'),t('Jet 1','喷口 1'),t('Main jet','主发动机'),t('Jet 3','喷口 3')];
    force.textContent=env.pending!=null?t('Next ','待执行 ')+names[env.pending]:env.action==null?'—':names[env.action];
  }else{
    const phase=env.gait.phase;
    reading.textContent=t('Feet down ','脚触地 ')+(state[8]+state[13])+'/2';
    force.textContent=trials.walker[id].config.structural_state_machine_walker?
      [null,t('Swing','迈步'),t('Lower','落脚'),t('Push off','蹬地')][phase]:
      t('Rhythm','节律')+' '+env.steps%trials.walker[id].config.gait_period;
  }
  notice.hidden=!env.done;
  if(!env.done)return;
  notice.dataset.ok=env.outcome==='landed'||env.outcome==='finish'||env.outcome==='limit'&&!lunar;
  notice.textContent={
    landed:t('Landed','已着陆'),impact:t('Hull contact','机身触地'),outside:t('Out of bounds','飞出范围'),
    limit:t('Step limit','达到步数上限'),finish:t('Finish reached','抵达终点'),fell:t('Fell','摔倒')
  }[env.outcome];
}
