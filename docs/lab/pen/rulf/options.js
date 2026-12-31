export const repository='amingclawdev/rulf-pen';
export const revision='913911375e136894e7c7ccc2053d78e709ed642b';
export const base='https://github.com/'+repository+'/blob/'+revision+'/';
export const runner=base+'rulf-pen-run-06/';
export const pairs=[['0304',4024983466],['0049',4019862980],['0000',4014872751]];
export function setting(grip){
  if(!/^rulf(-wide)?(-base|-v1)?$/.test(grip))return null;
  const wide=grip.includes('-wide'),version=grip.endsWith('-base')?'base':grip.endsWith('-v1')?'v1':'v2';
  return {wide,grip,version,menu:wide?'rulf-wide':'rulf',scene:wide?'thick':'standard',mm:wide?17.6:16};
}
