const weng=['Trinkle23897/beating-neural-nets','bbf62bc062c414a93d293769867ca0a9adfae2ae'];
const gerald=['geraldpeng6/robot-homework','21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c'];
const josephi=['chimeraHHH/Heuristic-Learning','2dd7bb533fbfa56f2000e1cc7db02c9a1afab2ee'];
const programs={
  spin:[...josephi,'pen/spin.py','46a7f12abf3d1ef44a794d8fb08db645093b0f4f1645723a1583a6da8efad7d4',995],
  hold:[...gerald,'pen/play.py','7f73a8b588967b5da3cbb4e3af85c9fb9fcd01327742a7830cdc6281baec2f88',355],
  base:[...weng,'unitree/365b.py','03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',365],
  thick:[...weng,'unitree/365b-thick.py','856e02999b8ace66e52a9cb970f21fcc03d5f7cbc7e811b0c8d4696e3ff6c19e',365]
};
export const batches={
  paired:[88000000,1024,2688],public:[845230,128,0],new:[2000000,1024,128],wider:[2010000,512,1152],validation:[1845230,1024,1664],
};
// Center height in the evaluator's encoded signal. See tools/pen/factors/METHOD.md.
const centerHeight=0.2327753274397071;
export const readings={
  look:['Full camera','完整观测','e',e=>e.slice()],
  'look-direction':['Direction only','只读方向','[0, 0, h0, *e[3:]]',e=>[0,0,centerHeight,...e.slice(3)]],
  'look-height':['Height only','只读高度','[0, 0, e[2], 1, 0, 0]',e=>[0,0,e[2],1,0,0]],
  'look-center':['Both fixed','两项固定','[0, 0, h0, 1, 0, 0]',()=>[0,0,centerHeight,1,0,0]],
  'look-zero':['Direction, h = 0','方向，高度置零','[0, 0, 0, *e[3:]]',e=>[0,0,0,...e.slice(3)]],
  'look-blind':['Both fixed, h = 0','两项固定，高度置零','[0, 0, 0, 1, 0, 0]',()=>[0,0,0,1,0,0]]
};
export function plan(grip){
  if(Object.hasOwn(readings,grip)){
    const baseline=plan('settle-base');
    return {...baseline,menu:'look',ranges:['public','validation'],wait:false,look:true,id:'pen',sample:1845240,
      variant:grip,sensor:readings[grip][3],expr:readings[grip][2]};
  }
  if(!/^(catch995(-wide|-spread)?(-base)?|catch995-wide-thick|settle(-base|-skip)?)$/.test(grip))return null;
  const menu=grip.replace(/-(base|skip|thick)$/,''),wide=menu==='catch995-wide',spread=menu==='catch995-spread';
  const wait=menu==='settle',id=wait?'settle355':'catch995';
  const variant=grip===menu?(wait?'hold':'spin'):grip.slice(menu.length+1);
  const key=variant==='skip'?'hold':variant;
  const [repo,sha,path,digest,size]=programs[key],source='https://github.com/'+repo+'/blob/'+sha+'/'+path;
  return {menu,wide,spread,wait,id,variant,key,repo,sha,path,digest,size,source,
    sample:spread?2010001:(wide||wait)?845241:845239,
    ranges:spread?['wider']:wait?['public','validation','paired']:['public','new']};
}
export function startIndex(cfg,seed){
  for(const group of cfg.ranges){
    const [first,n,offset]=batches[group],i=seed-first;
    if(Number.isInteger(i)&&i>=0&&i<n)return offset+i;
  }
  return -1;
}
