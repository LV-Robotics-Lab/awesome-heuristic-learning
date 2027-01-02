export const repo='shohuku/heuristic-learning-as-code';
export const sha='cf47a2281a2ebc461b1af6183706e18b46a1f937';
export const root='https://github.com/'+repo;
export const photos='examples/photos/';
export const days={
  clear:['Clear','明亮'],evening:['Dusk','黄昏'],night:['Night','夜间'],sideways:['Rotated','侧翻']
};
export const path=key=>key.startsWith('contract/')?key:photos+key;
export function lines(day){
  return [
    ['world.py',day==='clear'?28:day==='sideways'?30:36],
    ...[20,44,45,50,72].map(n=>['v05/policy.py',n]),
    ...[20,49,50,55,44,77].map(n=>['v06/policy.py',n])
  ];
}
