// Entries index the original statements in their own files. The interpreter
// supplies both the file and line so a moved statement can't silently light up.
export const statements={
  model:['sim_world.py',346],
  start:['sim_env.py',174],
  exposure:['sim_env.py',185],
  colors:['policy.py',186,190],
  fit:['policy.py',165],
  letters:['policy.py',289],
  plan:['policy.py',696],
  targets:['policy.py',766,776],
  stage:['sim_env.py',210],
  command:['sim_env.py',214],
  motion:['sim_env.py',216],
  holdCommand:['sim_env.py',221],
  hold:['sim_env.py',223],
  lost:['policy.py',708],
  slip:['policy.py',720],
  update:['policy.py',733],
  rest:['sim_env.py',258],
  verify:['sim_env.py',277],
  done:['sim_env.py',289,313]
};
export const order=Object.keys(statements);
export function bindLine(e){
  const [name,n]=statements[e.kind]||[];
  if(name!==e.file||n!==e.raw)throw Error(`SO-101 source mismatch: ${e.kind} ${e.file}:${e.raw}`);
  e.pos=order.indexOf(e.kind)+1;
  return e;
}
