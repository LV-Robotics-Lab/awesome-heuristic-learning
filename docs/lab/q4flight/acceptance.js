// Extract the functions at the verified commit. The CLI's worker pool, report
// writer and dependency on Node are excluded. Run its exact pass expression
// on either a fresh author simulation or the flight just flown by the viewer.
export function acceptance(path,source,record=false){
  if(path!=='tests/verify-mujoco.mjs')return source;
  const a=source.split('\n'),part=(lo,hi)=>a.slice(lo-1,hi).join('\n');
  const check=typeof process==='undefined'?
    'const assert={ok(x,m){if(!x)throw Error(m)},fail(m){throw Error(m)}};':part(7,7);
  if(!a[23].includes('audit(simulate(')||!a[25].includes('const pass'))throw Error('Flight test changed');
  if(record)a[23]=a[23].replace('audit(simulate(mode,craft))','audit(globalThis.q4Capture(simulate(mode,craft),seed))');
  // Negative controls use exactly the same reduced geometry as the author.
  return [check,part(8,14),part(17,90),
    'export {gates,configs,checkedRun,negative,trials,summarize,run};',
    'export function score(mode,seed,r,m){',part(25,42),
    'export function negativeGeometry(mode){',part(54,58),
    'return {...gate,[axis]:sizeMm/1000}}'].join('\n');
}
