// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Adapted from EnvPool v1.4.0. The JS controllers handle one environment at a time.
import {physics,configs} from './simulation.js?v=paths';
import {envWorld} from '../vendor/mj311/index.js';
import {models} from './models.js';
import {verified} from '../upstream.js';
import {explain} from './program.js?v=stand';
const upstream='https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#';
const lines = [
  'x, s, c = observe_cart_and_links(d)',
  'lower, upper = arctan2(s, c)',
  'v, w1, w2 = clip(d.qvel, -10, 10)',
  'u = -(0.14356*x + 0.25291*v)',
  'u -= 2.05959*lower + 6.21395*upper',
  'u -= 0.92724*w1 + 0.91623*w2',
  'd.ctrl[0] = clip(u, -1, 1)',
  'mj_step(m, d, nstep=5)'
];

export async function load({mj,zh,signal,options}){
  if(options?.scene==='backflip')return (await import('../hopper/index.js')).load({zh,signal,options});
  const t=(en,cn)=>zh?cn:en;
  if(options?.scene==='humanoid'&&options.rule)return (await import('./card/index.js')).load({signal,t,mode:options.rule,trial:options.trial});
  if(options?.scene==='walker'&&options.rule?.startsWith('cpg-'))return (await import('./cpg/index.js')).load({signal,t,method:options.rule});
  if(options?.scene==='walker'&&options.rule)return (await import('./mass/index.js')).load({signal,t,method:options.rule});
  const key=Object.hasOwn(models,options?.scene)?options.scene:'double';
  async function file(name){
    const r=await fetch(new URL(name,import.meta.url),{signal});
    if(!r.ok)throw Error(name+' HTTP '+r.status);
    return r.text();
  }
  if(options?.scene==='cheetah'){
    const {cheetah}=await import('./cheetah.js?v=paths');
    return cheetah({mj,signal,t,cpg:options.cpg,staged:options.staged,file});
  }
  const meta=models[key];
  const [world,raw]=await Promise.all([
    envWorld(key,meta.model,signal,options?.scalar),
    file((key==='stride'?'cheetah':key)+'.py.txt?v='+meta.program.slice(0,12))
  ]);
  await verified(new TextEncoder().encode(raw),meta.program);
  signal?.throwIfAborted();
  if(!Object.hasOwn(configs,key)){
    const [{variant},{guide}]=await Promise.all([import('./variants.js?v=paths'),import('./variation-guide.js?v=paths')]);
    return variant(key,world,raw,t,upstream,guide);
  }
  const sim=physics(world,key);
  const {data,config}=sim;
  function readout(){
    const {score,perturbed,outcome}=sim.metrics();
    const primary=key==='stand'?[outcome==='standing'?t('Standing','站立'):outcome==='down'?t('Down','倒地'):t('Torso height','躯干高度'),data.qpos[2].toFixed(3)+' m']:
      key==='humanoid'?[outcome==='unhealthy'?t('Fell at step','跌倒步数'):t('Forward speed','向前速度'),outcome==='unhealthy'?String(sim.metrics().moves):data.qvel[0].toFixed(2)+' m/s']:
      key==='reach'?[outcome==='reached'?t('Reached','已到达'):outcome==='missed'?t('Missed','未到达'):t('Scored gap','计分间距'),(100*sim.distance()).toFixed(2)+' cm']:
      key==='swim'?[t('Position x','位置 x'),data.qpos[0].toFixed(2)+' m']:
      key==='pole'?[t('Tilt','倾角'),(data.qpos[1]*180/Math.PI).toFixed(3)+'°']:
        [t('Scored tip height','计分摆尖高度'),data.site_xpos[2].toFixed(3)+' m'];
    return [primary,[perturbed?t('After push','有推力干扰'):t('Return','累计奖励'),score.toFixed(key==='pole'?0:4)]];
  }
  return {mj:world,...sim,...(explain(key,t)||{lines}),camera:{...config.camera,scene:key},
    source:upstream+config.anchor,raw,readout,detail:()=>({pool:sim.metrics()})};
}
