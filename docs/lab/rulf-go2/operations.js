// Position in our event stream and line in the upstream Python file are separate.
export const run='engine/runtime35.py',gait='engine/go2_v20/fourteen.py',archive='sim_policy/runtime.py';
const decision='decision.py';
export const points={
  start:[run,194],imu:[gait,195],stance:[gait,202],position:[gait,222],terrain:[gait,228],
  early:[decision,44],delta:[decision,65],later:['extend.py',37],middle:[archive,29],raw:[archive,28],
  action:[run,96],archive:[archive,49],gate:[gait,176],blend:[gait,475],turn:[gait,479],lift:[gait,483],
  leg:[gait,517],motor:[gait,527],order:[run,203],force:[run,204,206],physics:[run,207],peaks:[run,212],result:[run,229]
};
export const order=Object.keys(points),positions=Object.fromEntries(order.map((k,i)=>[k,i+1]));
export const row=pos=>points[order[pos-1]];
export const line=pos=>row(pos)[1];
export function statement(files,pos){
  const [file,n,end=n]=row(pos);
  return files[file].text.split('\n').slice(n-1,end).map(s=>s.trim()).join(' ');
}
