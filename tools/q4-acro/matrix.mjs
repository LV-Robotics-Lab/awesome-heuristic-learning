// Serialize the author's trials to keep a single CPU in use. The quick seed
// subsets and full ranges are the ones in tests/verify-mujoco.mjs L90–100.
export async function batch(test,quick,notify){
  const sweep={},summary=[];
  for(const {mode} of test.configs){
    const gate=test.gates.includes(mode);
    const ids=quick?(gate?[0,628,686,817,879,1019]:[0]):Array.from({length:gate?1024:64},(_,i)=>i);
    const rows=sweep[mode]=[];
    for(let j=0;j<ids.length;j+=16){
      rows.push(...test.trials(mode,ids.slice(j,j+16)));
      if(rows.length%128===0||rows.length===ids.length)notify({mode,completed:rows.length,total:ids.length});
    }
    summary.push(test.summarize(mode,rows));
  }
  return {sweep,summary};
}
