// Runs in a dedicated module Worker. The driver supplies the local docs URL.
export async function probe({root,tag,start=300000,count=500,legacy=false,local=true}){
  const {Runner}=await import(root+'lab/runner.js');
  const {load}=await import(root+'lab/fetch/golf/index.js');
  const task=tag==='reach30'?'reach':tag;
  const robot=await load({options:{task,tag,seed:start,local,legacy},compare:true});
  const runner=new Runner(robot),results=[],paths=new Set(),lines=new Set();
  const render=robot.mj.renderState;
  for(let seed=start;seed<start+count;seed++){
    runner.reset({seed});
    let steps=0,observations=0,decisions=0,hasWrist=false;
    while(!runner.done){
      runner.step();
      if(runner.done)break;
      const op=runner.ops.at(-1);
      if(!op.owner||!op.value||/NaN|Infinity/.test(op.value))throw Error(JSON.stringify(op));
      lines.add(op.line);
      if(op.owner.endsWith(' › play'))hasWrist=true;
      for(const c of op.calls||[]){
        paths.add(c.path);
        if(c.path.endsWith(' › mj_step'))steps+=c.n;
        if(c.path.endsWith(' › _get_obs'))observations+=c.n;
        if(c.path.endsWith(' › clip')){
          if(!hasWrist)throw Error('No Python trace');
          decisions+=c.n;hasWrist=false;
        }
      }
      if(render.time!==robot.data.time){
        render.qpos.set(robot.data.qpos);render.time=robot.data.time;
        robot.mj.mj_fwdPosition();
      }
    }
    const record=robot.result();
    if(record.steps!==observations||steps!==observations*20||observations!==decisions)
      throw Error(JSON.stringify({tag,seed,steps,observations,decisions}));
    record.qpos=Array.from(robot.data.qpos);
    results.push(record);
    if(results.length%50===0)postMessage({progress:results.length});
  }
  robot.dispose();
  return {tag,legacy,lines:[...lines],total:robot.lines.length,paths:[...paths],results};
}
