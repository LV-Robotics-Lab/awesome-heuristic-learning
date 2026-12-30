// Indices in the 2,100-row JEPA RGB paired sample, including extra
// earbud/recovery starts. Large seeds stay decimal strings in the worker.
export const layouts={
  jepa:[84,13],cube_turn:[0,2],marker_insertion:[10,21],
  airpods_insertion:[7,4,5,642,832,1439,1481],jepa_perturbation:[6,8,15,75]
};
export function settings(search,id='jepa2265'){
  const task=Object.hasOwn(layouts,search.get('task'))?search.get('task'):'cube_turn';
  const layout=layouts[task].find(v=>String(v)===search.get('layout'))??layouts[task][0];
  const pick=search.get('revision')??(id==='jepa1593'?'release':'brian');
  return {task,layout,revision:pick==='release'?'release':'brian'};
}
