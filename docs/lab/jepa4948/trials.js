// Each [index, seed] is a zero-based row from targets/results/holdout.
export const starts={
  plain:[[0,168837878600555],[1,502441601047023]],
  push:[[0,247028746185676],[1,524206873208239],[145,127599501830019]],
  late:[[0,482448096351594],[1,205199938079091]],
  cube:[[0,495493771991840],[7,134531711370048],[12,131056825821441],
    [2,51764707460759],[4,383647812977890],[1,88447873462480]],
  marker:[[0,132782936121954],[1,267320085290093]],
  buds:[[0,346619876554536],[1,31219051488746]]
};
export function settings(search){
  const task=Object.hasOwn(starts,search.get('task'))?search.get('task'):'push';
  const [index,seed]=starts[task].find(([,n])=>String(n)===search.get('layout'))??starts[task][0];
  return {task,index,seed};
}
