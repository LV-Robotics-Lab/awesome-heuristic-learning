export const seeds=[200000,845230,845231,845232,845233];
export const suites=['low','nominal','sweep','poke','mass','mixed'];
export function parse(grip,requested){
  const match=/^smooth(?:-(base|hybrid))?(?:-(nominal|sweep|poke|mass|mixed))?$/.exec(grip);
  if(!match)return;
  const mode=match[1]??'smooth',suite=match[2]??'low';
  const seed=seeds.includes(+requested)?+requested:seeds[0];
  return {seed,mode,suite,grip};
}
export const choice=(mode,suite)=>'smooth'+(mode==='smooth'?'':'-'+mode)+(suite==='low'?'':'-'+suite);
const root='https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/policies/';
export const baseRef={repo:'Trinkle23897/beating-neural-nets',sha:'e474aa969ba603e232554e2f2ac97b1f5824fb5d',
  path:'unitree/365b.py',file:'365b.py.txt',digest:'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b'};
export const source={
  smooth:root+'hl_smooth_sub600b.py',hybrid:root+'hl_v2_hybrid.py',
  base:'https://github.com/'+baseRef.repo+'/blob/'+baseRef.sha+'/'+baseRef.path
};
