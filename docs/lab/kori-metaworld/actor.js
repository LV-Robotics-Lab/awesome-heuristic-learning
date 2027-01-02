import * as programs from './translated.js';
export function actor(task,version){
  if(task==='peg-depth')task='peg-insert-side';
  const expert=programs[task.replaceAll('-','_')+'_get_action'];
  const precision=['peg-insert-side','assembly','disassemble'].includes(task);
  const isExpert=version==='expert';
  const state={task,v:Number(version.slice(1)),expert,i:0,t:0,phase:'approach',stage:'approach',time:0,
    // Sideways inherits Fast.switch even inside Slow.get_action(self, o).
    switch:version==='v1'?programs.first_switch:programs.fast_switch,
    version:precision&&version==='v3'?'v2':version};
  const run=isExpert?expert:!precision?programs.skill_get_action:
    version==='v1'?programs.first_get_action:version==='v3'?programs.side_get_action:programs.fast_get_action;
  const core=task.replace('peg-insert-side','peg-insertion-side').replaceAll('-','_');
  const teacher='sawyer_'+core+'_v3_policy.py';
  const files=isExpert?[teacher]:!precision?['skills.py',...(task.startsWith('stick')?[teacher]:[])]:
    version==='v1'?['first.py']:version==='v3'?['sideways.py','controller.py','first.py']:['controller.py'];
  return {files,
    act(o,trace){
      const action=run(state,Array.from(o),trace);
      if(action.length!==4||!action.every(Number.isFinite))throw Error('Invalid Sawyer action');
      return action;
    },
    phase(){return isExpert||task.startsWith('stick')&&!state.i?'expert':precision?state.stage:state.phase}};
}
