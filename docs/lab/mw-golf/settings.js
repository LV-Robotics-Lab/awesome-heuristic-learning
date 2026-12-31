// The task selector is shared with Fetch and Shadow under #golf-robot.
const sawyer=(size,en,cn,seed=300000)=>({label:['MT1 · '+en,'MT1 · '+cn],group:'Meta-World · Sawyer',size,seed});
export const variants={
  'mw-push':sawyer(62,'Push','推圆柱'),
  'mw-pick-place':sawyer(68,'Pick & place','抓放'),
  'mw-peg-insert-side':sawyer(66,'Insert peg','侧向插销'),
  'mw-reach':sawyer(31,'Reach','伸手'),
  'mw-button-press-topdown':sawyer(30,'Press button','按按钮'),
  'mw-window-open':sawyer(31,'Open window','开窗'),
  'mw-window-close':sawyer(28,'Close window','关窗'),
  'mw-drawer-open':sawyer(35,'Open drawer','拉抽屉'),
  'mw-drawer-close':sawyer(23,'Close drawer','关抽屉'),
  'mw-door-open':sawyer(43,'Open door','开门')
};

// Preserve the existing select, value, keyboard and change handler. Other
// families can opt in by specifying group on each task in the shared map.
export function groupTasks(select,tasks){
  const groups=new Map(),value=select.value;
  for(const option of Array.from(select.options)){
    const label=tasks[option.value].group||(option.value==='hand'?'Shadow':'Fetch');
    if(!groups.has(label)){
      const block=document.createElement('optgroup');
      block.label=label;select.append(block);groups.set(label,block);
    }
    groups.get(label).append(option);
  }
  select.value=value;
}
