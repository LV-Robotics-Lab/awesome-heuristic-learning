export const revisions=['yq','301','302','303','304','305','306','307','308'];
export const sizes=[2949,4063,3080,3048,3453,3020,4521,3033,4146];
export const paints=['JEPA','PEJA','EPJA'];
export const layouts=[84,90,111,117,141,163,6,12,44,73,78,86];

export function settings(params=new URLSearchParams()){
  const trial=Number(params.get('layout')),rev=params.get('revision'),color=params.get('paint');
  const layout=layouts.includes(trial)?trial:84;
  return {layout,revision:revisions.includes(rev)?rev:'301',paint:paints.includes(color)?color:'EPJA',
    task:layouts.indexOf(layout)<6?'jepa':'jepa_perturbation'};
}

const pin='790fb89b3ca53bec94de02c30dca95016df1efe6aa5281edeab7264c175deda1';
const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);
const raw=async(path,signal)=>{
  const response=await fetch(new URL(path,import.meta.url),{signal,credentials:'omit'});
  if(!response.ok)throw Error('Source HTTP '+response.status);
  return response.arrayBuffer();
};

export async function program(revision,signal,input){
  const {original,verified}=await import('../upstream.js');
  signal.throwIfAborted();
  if(!revisions.includes(revision))throw Error('Unknown program');
  const {repo,sha,files,baseline}=JSON.parse(decode(await verified(await raw('pins.json',signal),pin)));
  const file='edits/'+revision+'.py',path='green-j/'+file;
  const source=revision==='yq'?'https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/compact.py':
    'https://github.com/'+repo+'/blob/'+sha+'/'+path;
  const bytes=input??(revision==='yq'?await raw('../jepa2265/compact.py',signal):
    await original({repo,sha,path,file:'green-j/'+revision+'.py',digest:files[file],signal}));
  if(bytes.byteLength!==sizes[revisions.indexOf(revision)])throw Error('Source length');
  await verified(bytes,revision==='yq'?baseline:files[file]);
  return {code:decode(bytes),bytes,source};
}
