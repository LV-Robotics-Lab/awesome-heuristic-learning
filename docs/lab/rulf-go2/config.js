const trials=['A','B','C'];
export const variants=['V20','V29','raw'],branches=['R35','early','later','keep','3','4','wait'];
export const limits={forward_mm:650,cross_mm:400,tilt_mrad:600,yaw_mrad:450,recover_mrad:200,stop_mm_s:120,fault:0};
export const passes=(key,v)=>key==='forward_mm'?v>=limits[key]:v<=limits[key];
export const tags=['rulfTrial','rulfMode','rulfRow','rulfCut'];
export const titles=t=>({
  A:t('A · Rescue','A · 挽救'),B:t('B · Regression','B · 退步'),C:t('C · Holdout','C · 留出'),
  flat:t('Flat ground','平地'),s15:t('15 mm step','15 毫米台阶'),s30:t('30 mm step','30 毫米台阶'),
  s45:t('45 mm step','45 毫米台阶'),target:t('Targeted · 30 mm','定向 · 30 毫米')
});
export const modes=t=>({
  R35:t('Pitch rule','俯仰规则'),early:t('Early gate','早期规则'),later:t('Later test','延后决策'),
  keep:t('Keep','保持'),3:t('3 · Steer','3 · 转向'),4:t('4 · Lift','4 · 抬腿'),wait:t('Wait 4 ms','等 4 毫秒'),
  V20:t('V20 · Base','V20 · 基线'),V29:t('V29 · Gyro','V29 · 陀螺仪'),raw:t('Raw · 145 mm','原始距离 · 145 毫米')
});
export const actionCases=Object.freeze({flat:2176,s15:2081,s30:2113,s45:2281,target:177});
export const variant=c=>c.scene!=='pair'?c.scene:c.row<2048?'target':['flat','s15','s30','s45'][(c.row>>5)%4];
export function rows(k){
  if(k==='target')return Array.from({length:1024},(_,i)=>2*i);
  const base=2048+['flat','s15','s30','s45'].indexOf(k)*32;
  return Array.from({length:64},(_,i)=>base+(i%16)*2+(i>>4)*128);
}
export function select(k,c){
  if(Object.hasOwn(actionCases,k))return {scene:'pair',row:actionCases[k],mode:variants.includes(c.mode)?c.mode:'V29'};
  return {scene:k,mode:branches.includes(c.mode)?c.mode:'R35',cut:c.cut??546};
}
export function config(search){
  const p=new URLSearchParams(search),mode=p.get('rulfMode'),row=Number(p.get('rulfRow'));
  if(p.has('rulfRow')&&Number.isInteger(row)&&row>=0&&row<2560)
    return {scene:'pair',row,mode:variants.includes(mode)?mode:'V29'};
  const scene=p.get('rulfTrial'),cut=Number(p.get('rulfCut'));
  return {scene:trials.includes(scene)?scene:'A',mode:branches.includes(mode)?mode:'R35',
    cut:Number.isInteger(cut)&&cut>=535&&cut<=556?cut:546};
}
export function urlFor(url,c){
  for(const k of tags)url.searchParams.delete(k);
  if(c.scene==='pair'){
    url.searchParams.set('rulfRow',String(c.row));
    if(c.mode!=='V29')url.searchParams.set('rulfMode',c.mode);
  }else{
    if(c.scene!=='A')url.searchParams.set('rulfTrial',c.scene);
    if(c.mode!=='R35')url.searchParams.set('rulfMode',c.mode);
    if(c.cut!==546)url.searchParams.set('rulfCut',String(c.cut));
  }
  return url;
}

// The selected action is read from the running controller. Reference columns
// are consulted only in the inspector and can never change the scene.
export function comparison(refs,c,result){
  if(c.scene==='pair')return refs.archive[c.row][variants.indexOf(c.mode)];
  const op=result?.override?.[0];
  if(!op||op.at!==3132)return null;
  return refs.abc[c.scene][String(op.action)]??null;
}

export function project(e,s){
  const a=e.items;
  switch(e.op){
    case 'start':return {input:a[0],q:a[1],h:a[0].rise/1000,time:0,force:0,prep:e.prep};
    case 'imu':return {...s,imu:a,leg:null};
    case 'stance':return {...s,support:a[1]};
    case 'position':return {...s,estimate:a};
    case 'terrain':return {...s,rise:a};
    case 'early':return {...s,early:a};
    case 'later':
    case 'delta':return {...s,delta:a};
    case 'middle':return {...s,middle:a};
    case 'raw':return {...s,raw:a};
    case 'action':
    case 'archive':return {...s,decision:a,intervention:a[1]?a:s.intervention};
    case 'gate':return {...s,gate:a};
    case 'leg':return {...s,leg:a[0]};
    case 'motor':return {...s,motor:a[0],leg:null};
    case 'force':return {...s,force:a[1]};
    case 'physics':return {...s,time:a[0]*2,q:a[1]};
    case 'peaks':return {...s,peaks:a};
    case 'result':return {...s,result:e.result};
    default:return s;
  }
}
