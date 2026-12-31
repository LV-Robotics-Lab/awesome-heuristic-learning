export function preset(shape,sample,mode,noise){
  const path=['line','circle','eight'].includes(shape)?shape:'eight';
  const index=sample==='demo'||Number(sample)===-1?-1:
    /^(?:[0-9]|[12][0-9]|3[01])$/.test(String(sample))?Number(sample):24;
  const policy=['direct','feedback','rehearsed'].includes(mode)?mode:'feedback';
  return {myoTask:'arm',task:'myo-arm',path,index,policy,
    sigma:index>=0&&(noise==='1'||noise===1||Number(noise)===.01)?.01:0};
}
