export const repo='bingj1e/beating-neural-nets-fork',sha='471f12247e3c43930d56d27bc1a8316595e73304';
const root='https://github.com/'+repo+'/blob/'+sha+'/unitree/';
export function plan(grip){
  if(!/^reach(-wide)?(-base)?$/.test(grip))throw Error('Unknown reach option');
  const wide=grip.includes('wide'),name=grip.endsWith('-base')?'365b':'1000b';
  return {wide,name,n:wide?512:1024,mm:wide?17.6:16,first:wide?88100000:88000000,
    sample:wide?88100001:88000000,file:name+'.py',source:root+name+'.py'};
}
