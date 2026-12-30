export const tasks=['jepa','cube','marker','airpods'];
export const layouts=['default','42','1037858385120418'];
export function settings(search){
  const task=tasks.includes(search.get('task'))?search.get('task'):'jepa';
  const v=search.get('layout');
  return {task,layout:/^(0|[1-9]\d{0,17})$/.test(v)?v:'default'};
}
