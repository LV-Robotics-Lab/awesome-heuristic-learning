export const methods={solution:358,curl:250,static:34};
export const motions=['fist','wave','spread','mixed'];
export const digits=['Thumb','Index','Middle','Ring','Little'];
export const fingers=['拇指','食指','中指','无名指','小指'];
export const gestures=t=>({fist:t('Fist','握拳'),wave:t('Wave','逐指'),
  spread:t('Spread','张指'),mixed:t('Mixed','混合'),all:t('All moves','全部动作')});

export function normalize({split,subject,gesture,candidate}={}){
  if(!Object.hasOwn(methods,candidate))candidate='solution';
  if(split!=='dev')split='test';
  const count=split==='test'?8:4;
  if(!Number.isInteger(subject)||subject<0||subject>=count)subject=-1;
  if(!motions.includes(gesture))gesture='all';
  const length=(subject===-1?count:1)*(gesture==='all'?4:1)*90;
  return {candidate,split,subject,gesture,length,full:subject===-1&&gesture==='all'};
}
