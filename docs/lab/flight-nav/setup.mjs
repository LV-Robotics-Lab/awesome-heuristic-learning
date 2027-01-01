// Keep in sync with python/hl_sim.py:scenario and the three run_*.py CLIs.
export const modes=['dynamic_lidar','dynamic_depth','static_lidar','static_depth','tracking','lidar','depth'];
export function setup({mode='dynamic_lidar',model='perf',seed,map,speed,count=8,patrol=2.5,height=15}) {
  const i=modes.indexOf(mode),dynamic=i<2,tracking=i===4,perf=model==='perf';
  if(i<0) throw Error(mode);
  if(i>4)return {task:3,seed:seed??104000,map_type:map??'cave',policy:i===5?+perf:perf?2:3};
  const size=tracking?40:dynamic?60:34,start=dynamic?15:.35*size;
  const cfg={task:tracking?1:0,seed:seed??(tracking?7:42),map_type:map??'pillars',tree:'tree.ply',
    density:.8,resolution:.1,map_size:[size,size,tracking?8:height],start:[-start,0,1.8],
    goal:[tracking?-10:start,0,1.8],policy:tracking?+perf:i,speed:speed??(tracking?3:4)};
  if(!tracking) Object.assign(cfg,{perf,dynamic_obstacles:{count,seed:cfg.seed,speed_m_s:patrol}});
  return cfg;
}
export const end=(f,cfg)=>!!f[11]||f[8]>=(cfg.task===3?480:120);
export function record(wasm,i){
  const p=wasm._read_result(i),n=wasm._result_count();
  return wasm.HEAPF32.slice(p/4,p/4+n);
}
export function init(wasm,cfg){
  const err=wasm.ccall('open_flight','string',['string'],[JSON.stringify(cfg)]);
  if(err)throw new Error(err);
}
export function advance(wasm){
  const err=wasm.ccall('fly_tick','string',[],[]);
  if(err)throw new Error(err);
}
