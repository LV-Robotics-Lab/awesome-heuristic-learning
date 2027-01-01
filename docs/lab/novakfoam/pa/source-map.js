// The event must match the line at the active interpreter frame or its caller.
export const statements={
  model:['sim_world.py',95],start:['sim_env.py',65],exposure:['sim_env.py',74],
  colors:['policy.py',114],fit:['policy.py',89],letters:['policy.py',125],
  plan:['sim_env.py',121],targets:['sim_env.py',124],fault:['sim_env.py',132],
  stage:['sim_env.py',99],command:['sim_env.py',109],motion:['sim_env.py',110],
  trim:['sim_env.py',137],relieve:['sim_env.py',141],contact:['sim_env.py',153],
  restore:['sim_env.py',155],update:['sim_env.py',161],rest:['sim_env.py',170],
  visual:['sim_env.py',176],truth:['sim_env.py',177],verify:['sim_env.py',179],
  done:['sim_env.py',181,184]
};
export const order=Object.keys(statements);
export const sourceLine=pos=>statements[order[pos-1]][1];
export function bindLine(e){
  const [name,line]=statements[e.kind]||[];
  if(e.file!==name||e.raw!==line)throw Error('Unexpected P+A event '+e.kind+' at '+e.file+':'+e.raw);
  e.pos=order.indexOf(e.kind)+1;
  return e;
}
