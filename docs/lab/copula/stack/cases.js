// Inputs from Copula Lab's test-stack.mjs in test order. No prerecorded poses.
export const seed=3632321;
export const cases=[];
for(const word of ['EE','JEPA','AA','PP','II','CODE'])
  for(const top of [0,1])for(const yaw of [0,.18])cases.push({test:'pair',word,top,yaw});
for(const word of ['AA','PP','II','JJ','EE','JEPA','CODE','EP','PE','RR'])cases.push({test:'drag',word});
for(const dx of [.007,.012,.020])for(const yaw of [0,Math.PI-.2,Math.PI,Math.PI+.2])
  cases.push({test:'offset',word:'JEPA',top:3,dx,yaw});
cases.push({test:'partial',word:'EE',top:0},{test:'blank',word:'EE'},
  {test:'original',word:'EE'},{test:'preset',word:'JEPA',top:3});
for(const word of ['JEPA','CODE','HELLO','COPULA'])cases.push({test:'clear',word});

// Four clear starts used separately by the original test-hand.mjs.
const drags=['EE','AA','PP','II'].map(word=>({test:'hand',word}));
drags.push({test:'pointer',word:'JEPA'},{test:'collision',word:'JEPA'});
export function fixtureAt(index){return cases[index]??drags[index-cases.length]}

export function stackOptions(p){
  const layout=p.get('layout');
  let index=/^(?:[0-9]|[1-4][0-9]|5[0-9])$/.test(layout)?Number(layout):49;
  const revision=p.get('revision');
  const single=revision==='single'||index===48&&revision!=='recovery';
  // The old-controller negative control uses the same EE drag as fixture 28.
  if(index===48)index=28;
  return {task:'stack',seed,index,revision:single?'single':'recovery',single};
}

export function groups(t){
  return [
    [t('Start here','推荐对照'),[49,28,58,59,46,47,50]],
    [t('Overlapping pair','成对叠放'),Array.from({length:24},(_,i)=>i)],
    [t('Push a second letter underneath','移入下层字母'),[24,25,26,27,29,30,31,32,33]],
    [t('P offset and rotation','P 偏移与旋转'),Array.from({length:12},(_,i)=>i+34)],
    [t('Clear start','无遮挡'),[51,52,53]],
    [t('Short drag starts','短拖拽开局'),[54,55,56,57]]
  ];
}
export function title(index,t){
  const {test,word,yaw,top,dx}=fixtureAt(index);
  const label={
    preset:t('JEPA · A on P','JEPA · A 叠在 P 上'),
    partial:t('EE · Sides out 1.8 s','EE · 侧视丢失 1.8 秒'),
    blank:t('EE · Blank top view','EE · 顶视全黑'),
    pointer:t('JEPA · Shift drag','JEPA · Shift 拖动'),
    collision:t('JEPA · Collision','JEPA · 拖动碰撞'),
    hand:word+t(' · Stack after finish',' · 归位后叠放'),
    clear:word+t(' · Clear',' · 无遮挡'),drag:word+t(' · Slide under',' · 移入下层')
  };
  if(test==='pair')return word+' · '+word[top]+(top+1)+t(' above',' 在上')+' · '+yaw+' rad';
  if(test==='offset')return 'P · '+Math.round(dx*1e3)+' mm · '+(yaw*180/Math.PI).toFixed(1)+'°';
  return label[test];
}

export const origin='https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters';
